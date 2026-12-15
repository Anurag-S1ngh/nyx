/**
 * The try-on pipeline: photo in, stored result out.
 *
 * Every step is safe to repeat. A try-on is cached by hash(photo, garment, title),
 * and each row sends Clothsy a stable Idempotency-Key, so a retry can never start
 * or charge a second try-on.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { type Clothsy, ClothsyError, RateLimitError } from "@nyx/clothsy";
import type { Database } from "@nyx/db";
import {
	consents,
	creditSnapshots,
	garments,
	personPhotos,
	tryOns,
} from "@nyx/db/schema/index";
import { and, count, eq, inArray, isNull, ne } from "drizzle-orm";

import {
	answerQuestion,
	composeReport,
	FitObservation,
	observeFit,
	type VisionConfig,
} from "./fit-report";

export type PipelineDeps = {
	db: Database;
	clothsy: Clothsy;
	/** Private folder for photos and results. Never served directly. */
	storageDir: string;
	/** Folder that garment paths like "/garments/x.jpg" are read from (the web app's public/). */
	publicDir: string;
	/** Refuse new try-ons once the balance is at or below this. */
	creditFloor: number;
	/** Most new (charged) try-ons one consent may start. Cached ones don't count. Default: no cap. */
	perPersonLimit?: number;
};

export type TryOnRow = typeof tryOns.$inferSelect;

/** A failure the user can act on. `code` is Clothsy's code or one of ours. */
export class PipelineError extends Error {
	constructor(
		public code: string,
		message: string,
		public retryAfter?: number,
	) {
		super(message);
	}
}

/** Spoken to the user, so plain words and a next step. */
const MESSAGES: Record<string, string> = {
	PERSON_PHOTO_REJECTED:
		"That photo didn't work. It needs to show just you, from head to feet, facing the camera. Let's take it again.",
	IMAGE_REJECTED:
		"That photo can't be used for a try-on. Let's take a different one.",
	GARMENT_REJECTED: "This item can't be tried on. Please pick another one.",
	IMAGE_TOO_LARGE: "That photo is too large. Please take it again.",
	UNSUPPORTED_IMAGE:
		"That file isn't a photo we can use. Please use a JPEG or PNG.",
	INSUFFICIENT_CREDITS: "Try-ons are paused right now. Please come back later.",
	CREDIT_FLOOR: "Try-ons are paused right now. Please come back later.",
	PER_PERSON_LIMIT:
		"You've used all your try-ons for this session. You can still listen to, ask about and compare the ones you've made.",
	RATE_LIMITED: "Lots of try-ons are running. Yours will start in a moment.",
	CONSENT_REQUIRED: "We need your agreement before we can use your photo.",
	CONSENT_REVOKED: "You withdrew your agreement, so this photo can't be used.",
	NOT_FOUND: "We couldn't find that. Please start again.",
	FAILED: "That try-on didn't finish. You weren't charged. Please try again.",
	REPORT_FAILED:
		"I couldn't describe this try-on just now. The picture is ready; try asking again in a moment.",
};
const FALLBACK_MESSAGE =
	"Something went wrong on our side. Please try again in a moment.";

export const messageFor = (code: string) => MESSAGES[code] ?? FALLBACK_MESSAGE;

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const sha256 = (data: Uint8Array | string) =>
	createHash("sha256").update(data).digest("hex");

function sniffType(bytes: Uint8Array): "image/jpeg" | "image/png" | null {
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
		return "image/jpeg";
	if (
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47
	)
		return "image/png";
	return null;
}

/** Turn SDK errors into PipelineErrors; rethrow anything else. */
function toPipelineError(error: unknown): never {
	if (error instanceof RateLimitError) {
		throw new PipelineError(
			"RATE_LIMITED",
			messageFor("RATE_LIMITED"),
			error.retryAfter ?? 5,
		);
	}
	if (error instanceof ClothsyError)
		throw new PipelineError(error.code, messageFor(error.code));
	throw error;
}

async function one<T>(rows: Promise<T[]>): Promise<T | undefined> {
	return (await rows)[0];
}

export async function recordConsent(
	deps: PipelineDeps,
	input: {
		method: "spoken" | "typed";
		statement: string;
		statementVersion: string;
		audioSha256?: string;
	},
) {
	const [row] = await deps.db
		.insert(consents)
		.values({ ...input, adultAttested: true })
		.returning();
	if (!row) throw new Error("Consent insert returned no row.");
	return row;
}

async function activeConsent(deps: PipelineDeps, consentId: string) {
	const consent = await one(
		deps.db.select().from(consents).where(eq(consents.id, consentId)),
	);
	if (!consent)
		throw new PipelineError("CONSENT_REQUIRED", messageFor("CONSENT_REQUIRED"));
	if (consent.revokedAt)
		throw new PipelineError("CONSENT_REVOKED", messageFor("CONSENT_REVOKED"));
	return consent;
}

/**
 * Store a consented photo and upload it to Clothsy. The photo should already be
 * resized and re-encoded in the browser (strips EXIF/GPS); here we only verify it.
 */
export async function savePersonPhoto(
	deps: PipelineDeps,
	input: { consentId: string; bytes: Uint8Array },
) {
	await activeConsent(deps, input.consentId);
	if (input.bytes.byteLength > MAX_IMAGE_BYTES) {
		throw new PipelineError("IMAGE_TOO_LARGE", messageFor("IMAGE_TOO_LARGE"));
	}
	const type = sniffType(input.bytes);
	if (!type)
		throw new PipelineError(
			"UNSUPPORTED_IMAGE",
			messageFor("UNSUPPORTED_IMAGE"),
		);

	const hash = sha256(input.bytes);
	const storagePath = join(
		"photos",
		`${hash}.${type === "image/png" ? "png" : "jpg"}`,
	);
	await mkdir(join(deps.storageDir, "photos"), { recursive: true });
	await writeFile(join(deps.storageDir, storagePath), input.bytes);

	const uploaded = await deps.clothsy.images
		.upload(input.bytes, { contentType: type })
		.catch(toPipelineError);
	const [row] = await deps.db
		.insert(personPhotos)
		.values({
			consentId: input.consentId,
			sha256: hash,
			storagePath,
			clothsyImageId: uploaded.id,
			clothsyImageExpiresAt: new Date(uploaded.expiresAt),
			bytes: input.bytes.byteLength,
		})
		.returning();
	if (!row) throw new Error("Photo insert returned no row.");
	return row;
}

/** A Clothsy image id for this photo, re-uploading if the 24-hour id has (nearly) expired. */
async function liveImageId(
	deps: PipelineDeps,
	photo: typeof personPhotos.$inferSelect,
) {
	const marginMs = 5 * 60 * 1000;
	const expiresAt = photo.clothsyImageExpiresAt?.getTime() ?? 0;
	if (photo.clothsyImageId && expiresAt - marginMs > Date.now())
		return photo.clothsyImageId;
	if (!photo.storagePath)
		throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));

	const bytes = new Uint8Array(
		await readFile(join(deps.storageDir, photo.storagePath)),
	);
	const type = sniffType(bytes) ?? "image/jpeg";
	const uploaded = await deps.clothsy.images
		.upload(bytes, { contentType: type })
		.catch(toPipelineError);
	await deps.db
		.update(personPhotos)
		.set({
			clothsyImageId: uploaded.id,
			clothsyImageExpiresAt: new Date(uploaded.expiresAt),
		})
		.where(eq(personPhotos.id, photo.id));
	return uploaded.id;
}

/**
 * Clothsy fetches HTTPS URLs itself. Local paths are uploaded instead (free),
 * so the catalog works without public hosting.
 */
async function garmentSource(deps: PipelineDeps, imageUrl: string) {
	if (imageUrl.startsWith("https://")) return { url: imageUrl };
	// shortcut: uploads on every try-on (free, 30/min limit); cache the 24-hour id if that limit bites.
	const path = join(deps.publicDir, imageUrl);
	if (!path.startsWith(join(deps.publicDir, "/")))
		throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));
	const bytes = new Uint8Array(await readFile(path));
	const type = sniffType(bytes);
	if (!type)
		throw new PipelineError(
			"UNSUPPORTED_IMAGE",
			messageFor("UNSUPPORTED_IMAGE"),
		);
	const uploaded = await deps.clothsy.images
		.upload(bytes, { contentType: type })
		.catch(toPipelineError);
	return { imageId: uploaded.id };
}

/** Each consent may start a limited number of new try-ons, so one visitor can't spend the reserve. */
async function checkPerPersonLimit(deps: PipelineDeps, consentId: string) {
	if (deps.perPersonLimit == null) return;
	const [used] = await deps.db
		.select({ n: count() })
		.from(tryOns)
		.innerJoin(personPhotos, eq(tryOns.personPhotoId, personPhotos.id))
		.where(
			and(
				eq(personPhotos.consentId, consentId),
				inArray(tryOns.status, ["pending", "success"]),
			),
		);
	if ((used?.n ?? 0) >= deps.perPersonLimit) {
		throw new PipelineError("PER_PERSON_LIMIT", messageFor("PER_PERSON_LIMIT"));
	}
}

/** Read the balance (free), record it, and refuse when at or below the floor. */
export async function checkCredits(deps: PipelineDeps) {
	const credits = await deps.clothsy.account.credits().catch(toPipelineError);
	await deps.db.insert(creditSnapshots).values({ credits });
	if (credits <= deps.creditFloor)
		throw new PipelineError("CREDIT_FLOOR", messageFor("CREDIT_FLOOR"));
	return credits;
}

/**
 * Start a try-on, or return the one already started for this photo + garment.
 * Cached successes cost nothing; only a new start checks the credit floor.
 */
export async function startTryOn(
	deps: PipelineDeps,
	input: { personPhotoId: string; garmentId: string },
): Promise<TryOnRow> {
	const photo = await one(
		deps.db
			.select()
			.from(personPhotos)
			.where(eq(personPhotos.id, input.personPhotoId)),
	);
	if (!photo || photo.deletedAt)
		throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));
	await activeConsent(deps, photo.consentId);
	const garment = await one(
		deps.db.select().from(garments).where(eq(garments.id, input.garmentId)),
	);
	if (!garment?.active)
		throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));

	// Cache key: one try-on per photo + garment + title.
	const idempotencyKey = sha256(
		`${photo.sha256}|${garment.id}|${garment.title}`,
	);
	let row = await one(
		deps.db
			.select()
			.from(tryOns)
			.where(eq(tryOns.idempotencyKey, idempotencyKey)),
	);

	// Started already, or finished: return it. Pending ones are advanced by getTryOn.
	if (row && (row.status === "pending" || row.status === "success")) return row;

	await checkPerPersonLimit(deps, photo.consentId);
	await checkCredits(deps);

	// Clothsy replays a failed try-on for a reused key, so move the failed row
	// aside (it stays in the ledger) and start a fresh one under the base key.
	if (row?.status === "failed") {
		await update(deps, row.id, {
			idempotencyKey: `${idempotencyKey}-failed-${row.id}`,
		});
		row = undefined;
	}

	if (!row) {
		[row] = await deps.db
			.insert(tryOns)
			.values({
				idempotencyKey,
				personPhotoId: photo.id,
				garmentId: garment.id,
				title: garment.title,
			})
			.onConflictDoNothing()
			.returning();
		// Lost a race with a parallel request for the same key: use theirs.
		row ??= await one(
			deps.db
				.select()
				.from(tryOns)
				.where(eq(tryOns.idempotencyKey, idempotencyKey)),
		);
		if (!row) throw new Error("Try-on insert returned no row.");
	}

	try {
		const created = await deps.clothsy.tryons.create({
			person: { imageId: await liveImageId(deps, photo) },
			garment: await garmentSource(deps, garment.imageUrl),
			title: garment.title,
			consent: true,
			// Stable per row, so retries of this row never double-charge,
			// while a fresh row after a failure gets a fresh try-on.
			idempotencyKey: `nyx-${row.id}`,
		});
		return await update(deps, row.id, {
			clothsyTryOnId: created.id,
			status: "pending",
			startedAt: new Date(),
			errorCode: null,
			message: null,
		});
	} catch (error) {
		// Rate limits stay "queued" so the next call retries with the same key.
		const code = error instanceof ClothsyError ? error.code : "INTERNAL_ERROR";
		await update(deps, row.id, {
			status: code === "RATE_LIMITED" ? "queued" : "error",
			errorCode: code,
			message: messageFor(code),
		});
		toPipelineError(error);
	}
}

async function update(
	deps: PipelineDeps,
	id: string,
	values: Partial<typeof tryOns.$inferInsert>,
) {
	const [row] = await deps.db
		.update(tryOns)
		.set(values)
		.where(eq(tryOns.id, id))
		.returning();
	if (!row) throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));
	return row;
}

/**
 * One poll. Pending try-ons are checked with Clothsy; a finished result is
 * copied to our storage straight away (Clothsy's URL dies after 24 hours).
 */
export async function getTryOn(
	deps: PipelineDeps,
	id: string,
): Promise<TryOnRow> {
	const row = await one(deps.db.select().from(tryOns).where(eq(tryOns.id, id)));
	if (!row) throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));
	if (row.status !== "pending" || !row.clothsyTryOnId) return row;

	const remote = await deps.clothsy.tryons
		.retrieve(row.clothsyTryOnId)
		.catch(toPipelineError);
	if (remote.status === "pending") return row;

	const completedAt = new Date();
	const latencyMs = row.startedAt
		? completedAt.getTime() - row.startedAt.getTime()
		: null;
	if (remote.status === "failed" || !remote.resultUrl) {
		return update(deps, row.id, {
			status: "failed",
			errorCode: "FAILED",
			message: remote.message ?? messageFor("FAILED"),
			completedAt,
			latencyMs,
		});
	}

	const response = await fetch(remote.resultUrl);
	if (!response.ok) return row; // Try again on the next poll; the URL lasts 24 hours.
	const bytes = new Uint8Array(await response.arrayBuffer());
	const ext = sniffType(bytes) === "image/png" ? "png" : "jpg";
	const resultPath = join("results", `${row.id}.${ext}`);
	await mkdir(join(deps.storageDir, "results"), { recursive: true });
	// Bytes exactly as downloaded, so Clothsy's embedded AI label survives.
	await writeFile(join(deps.storageDir, resultPath), bytes);

	return update(deps, row.id, {
		status: "success",
		resultPath,
		completedAt,
		latencyMs,
	});
}

/** Bytes of a finished result, for the results route. */
export async function readResult(
	deps: Pick<PipelineDeps, "db" | "storageDir">,
	id: string,
) {
	const row = await one(deps.db.select().from(tryOns).where(eq(tryOns.id, id)));
	if (row?.status !== "success" || !row.resultPath) return null;
	const bytes = new Uint8Array(
		await readFile(join(deps.storageDir, row.resultPath)),
	);
	return { bytes, type: sniffType(bytes) ?? "image/jpeg" };
}

/**
 * Delete a person's photo and every try-on made from it, and withdraw their
 * consent. Credit ledger rows stay (they record what was spent) but lose
 * their image and leave the cache. Sample-model sessions only withdraw the
 * session's consent: the sample is no one's personal data, and its cached
 * try-ons are shared.
 */
export async function deletePersonData(
	deps: Pick<PipelineDeps, "db" | "storageDir">,
	input: { personPhotoId?: string; consentId?: string },
) {
	const photo = input.personPhotoId
		? await one(
				deps.db
					.select()
					.from(personPhotos)
					.where(eq(personPhotos.id, input.personPhotoId)),
			)
		: undefined;
	const consentId = photo?.consentId ?? input.consentId;
	if (!consentId) throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));
	const consent = await one(
		deps.db.select().from(consents).where(eq(consents.id, consentId)),
	);
	if (!consent) throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));

	const now = new Date();
	await deps.db
		.update(consents)
		.set({ revokedAt: consent.revokedAt ?? now })
		.where(eq(consents.id, consentId));
	if (
		!photo ||
		photo.deletedAt ||
		consent.statementVersion.startsWith("sample")
	)
		return { deleted: 0 };

	const rows = await deps.db
		.select()
		.from(tryOns)
		.where(eq(tryOns.personPhotoId, photo.id));
	for (const row of rows) {
		if (row.resultPath)
			await rm(join(deps.storageDir, row.resultPath), { force: true });
		await deps.db
			.update(tryOns)
			.set({
				resultPath: null,
				idempotencyKey: `${row.idempotencyKey}-deleted-${row.id}`,
			})
			.where(eq(tryOns.id, row.id));
	}
	await deps.db
		.update(personPhotos)
		.set({ deletedAt: now, clothsyImageId: null, storagePath: null })
		.where(eq(personPhotos.id, photo.id));

	// The stored file is shared by identical uploads; remove it once nobody uses it.
	const stillUsed = await one(
		deps.db
			.select({ id: personPhotos.id })
			.from(personPhotos)
			.where(
				and(
					eq(personPhotos.sha256, photo.sha256),
					isNull(personPhotos.deletedAt),
					ne(personPhotos.id, photo.id),
				),
			),
	);
	if (!stillUsed && photo.storagePath)
		await rm(join(deps.storageDir, photo.storagePath), { force: true });
	return { deleted: rows.length };
}

export type ReportDeps = Pick<
	PipelineDeps,
	"db" | "storageDir" | "publicDir"
> & { vision: VisionConfig };

async function garmentImageBytes(
	deps: Pick<PipelineDeps, "publicDir">,
	imageUrl: string,
) {
	if (imageUrl.startsWith("https://")) {
		const response = await fetch(imageUrl);
		if (!response.ok)
			throw new Error(`Garment image returned ${response.status}.`);
		return new Uint8Array(await response.arrayBuffer());
	}
	const path = join(deps.publicDir, imageUrl);
	if (!path.startsWith(join(deps.publicDir, "/")))
		throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));
	return new Uint8Array(await readFile(path));
}

/** The try-on's observation, asking the vision model once and storing the answer. */
async function observation(deps: ReportDeps, tryOnId: string) {
	const row = await one(
		deps.db.select().from(tryOns).where(eq(tryOns.id, tryOnId)),
	);
	if (row?.status !== "success" || !row.resultPath)
		throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));
	const garment = await one(
		deps.db.select().from(garments).where(eq(garments.id, row.garmentId)),
	);
	if (!garment) throw new PipelineError("NOT_FOUND", messageFor("NOT_FOUND"));

	if (row.fitObservation) {
		return {
			row,
			garment,
			source: row.fitObservation.source,
			observation: FitObservation.parse(row.fitObservation.observation),
		};
	}

	let obs: FitObservation;
	try {
		// Mock mode never looks at the images.
		const empty = new Uint8Array();
		const live = deps.vision.mode === "live";
		const product = live
			? await garmentImageBytes(deps, garment.imageUrl)
			: empty;
		const result = live
			? new Uint8Array(await readFile(join(deps.storageDir, row.resultPath)))
			: empty;
		obs = await observeFit(deps.vision, {
			garmentTitle: garment.title,
			product: { bytes: product, type: sniffType(product) ?? "image/jpeg" },
			result: { bytes: result, type: sniffType(result) ?? "image/jpeg" },
			fitNotes: garment.fitNotes,
		});
	} catch (error) {
		console.error("Fit report failed:", error);
		throw new PipelineError("REPORT_FAILED", messageFor("REPORT_FAILED"));
	}
	const source =
		deps.vision.mode === "live" ? ("model" as const) : ("mock" as const);
	await deps.db
		.update(tryOns)
		.set({
			fitObservation: {
				source,
				model: deps.vision.mode === "live" ? deps.vision.model : undefined,
				observation: obs,
			},
		})
		.where(eq(tryOns.id, row.id));
	return { row, garment, source, observation: obs };
}

export async function getFitReport(deps: ReportDeps, tryOnId: string) {
	const {
		garment,
		source,
		observation: obs,
	} = await observation(deps, tryOnId);
	return { ...composeReport(obs, garment.title), source };
}

/** Follow-up questions are answered from the stored observation: no new try-on, no new image. */
export async function askAboutTryOn(
	deps: ReportDeps,
	tryOnId: string,
	question: string,
) {
	const { garment, observation: obs } = await observation(deps, tryOnId);
	return { answer: answerQuestion(obs, garment, question) };
}
