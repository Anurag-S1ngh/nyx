import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
	Clothsy,
	createMockServer,
	MOCK_TRIGGERS,
	type MockServer,
} from "@nyx/clothsy";
import { createDb } from "@nyx/db";
import { consents, garments, tryOns } from "@nyx/db/schema/index";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";

import {
	askAboutTryOn,
	deletePersonData,
	getFitReport,
	getTryOn,
	type PipelineDeps,
	PipelineError,
	readResult,
	recordConsent,
	savePersonPhoto,
	startTryOn,
} from "./tryon";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

let server: MockServer;
let deps: PipelineDeps;

beforeEach(async () => {
	server = createMockServer({ latencyMs: 20 });
	const db = createDb({ DATABASE_URL: ":memory:" });
	await migrate(db, {
		migrationsFolder: join(import.meta.dir, "../../db/src/migrations"),
	});
	await db.insert(garments).values([
		{ id: "local", title: "Linen shirt", imageUrl: "/garments/shirt.jpg" },
		{
			id: "blazer",
			title: "Navy wool blazer",
			imageUrl: "https://cdn.example.com/blazer.jpg",
		},
		{
			id: "bad",
			title: `Dress ${MOCK_TRIGGERS.fail}`,
			imageUrl: "https://cdn.example.com/dress.jpg",
		},
		{
			id: "rejected",
			title: `Coat ${MOCK_TRIGGERS.rejectGarment}`,
			imageUrl: "https://cdn.example.com/coat.jpg",
		},
	]);
	deps = {
		db,
		clothsy: new Clothsy({
			apiKey: "clothsy_mock_key",
			fetch: server.fetch,
			maxRetries: 0,
		}),
		storageDir: await mkdtemp(join(tmpdir(), "nyx-test-")),
		publicDir: "",
		creditFloor: 15,
	};
});

afterEach(() => rm(deps.storageDir, { recursive: true, force: true }));

async function photo() {
	const consent = await recordConsent(deps, {
		method: "typed",
		statement: "I agree",
		statementVersion: "v1",
	});
	return savePersonPhoto(deps, { consentId: consent.id, bytes: JPEG });
}

async function settle(id: string) {
	for (let i = 0; i < 50; i++) {
		const row = await getTryOn(deps, id);
		if (row.status !== "pending") return row;
		await Bun.sleep(10);
	}
	throw new Error("try-on never settled");
}

const codeOf = (p: Promise<unknown>) =>
	p.then(
		() => null,
		(e: PipelineError) => e.code,
	);

describe("try-on pipeline", () => {
	test("photo → start → poll stores the result and charges one credit", async () => {
		const p = await photo();
		const started = await startTryOn(deps, {
			personPhotoId: p.id,
			garmentId: "blazer",
		});
		expect(started.status).toBe("pending");

		const done = await settle(started.id);
		expect(done.status).toBe("success");
		expect(done.latencyMs).toBeGreaterThanOrEqual(0);
		expect((await readResult(deps, done.id))?.bytes).toEqual(JPEG);
		expect(server.charged()).toBe(1);
	});

	test("asking again for the same photo + garment reuses the try-on, at no cost", async () => {
		const p = await photo();
		const first = await startTryOn(deps, {
			personPhotoId: p.id,
			garmentId: "blazer",
		});
		await settle(first.id);
		const again = await startTryOn(deps, {
			personPhotoId: p.id,
			garmentId: "blazer",
		});
		expect(again.id).toBe(first.id);
		expect(again.status).toBe("success");
		expect(server.charged()).toBe(1);
	});

	test("a failed try-on is refunded, and retrying starts a fresh one", async () => {
		const p = await photo();
		const first = await settle(
			(await startTryOn(deps, { personPhotoId: p.id, garmentId: "bad" })).id,
		);
		expect(first.status).toBe("failed");

		const retry = await startTryOn(deps, {
			personPhotoId: p.id,
			garmentId: "bad",
		});
		expect(retry.id).not.toBe(first.id);
		expect(retry.status).toBe("pending");
		expect(server.charged()).toBe(0);
		expect(await deps.db.select().from(tryOns)).toHaveLength(2);
	});

	test("Clothsy rejections become speakable errors", async () => {
		const p = await photo();
		const error = await startTryOn(deps, {
			personPhotoId: p.id,
			garmentId: "rejected",
		}).catch((e) => e);
		expect(error).toBeInstanceOf(PipelineError);
		expect(error.code).toBe("GARMENT_REJECTED");
		expect(error.message).toContain("pick another");
	});

	test("no new try-on starts at or below the credit floor", async () => {
		const p = await photo();
		deps.creditFloor = 100;
		expect(
			await codeOf(
				startTryOn(deps, { personPhotoId: p.id, garmentId: "blazer" }),
			),
		).toBe("CREDIT_FLOOR");
		expect(server.charged()).toBe(0);
	});

	test("a revoked consent blocks new try-ons", async () => {
		const p = await photo();
		await deps.db
			.update(consents)
			.set({ revokedAt: new Date() })
			.where(eq(consents.id, p.consentId));
		expect(
			await codeOf(
				startTryOn(deps, { personPhotoId: p.id, garmentId: "blazer" }),
			),
		).toBe("CONSENT_REVOKED");
	});

	test("an expired Clothsy image id is re-uploaded from storage", async () => {
		const p = await photo();
		const { personPhotos } = await import("@nyx/db/schema/index");
		await deps.db
			.update(personPhotos)
			.set({ clothsyImageId: "img_gone", clothsyImageExpiresAt: new Date(0) })
			.where(eq(personPhotos.id, p.id));
		const done = await settle(
			(await startTryOn(deps, { personPhotoId: p.id, garmentId: "blazer" })).id,
		);
		expect(done.status).toBe("success");
	});

	test("a garment under public/ is uploaded instead of fetched by URL", async () => {
		deps.publicDir = deps.storageDir;
		await mkdir(join(deps.publicDir, "garments"), { recursive: true });
		await writeFile(join(deps.publicDir, "garments/shirt.jpg"), JPEG);
		const p = await photo();
		const done = await settle(
			(await startTryOn(deps, { personPhotoId: p.id, garmentId: "local" })).id,
		);
		expect(done.status).toBe("success");
	});

	test("the fit report is made once, stored, and answers follow-ups", async () => {
		const p = await photo();
		const done = await settle(
			(await startTryOn(deps, { personPhotoId: p.id, garmentId: "blazer" })).id,
		);
		const reportDeps = { ...deps, vision: { mode: "mock" as const } };
		const report = await getFitReport(reportDeps, done.id);
		expect(report.trust).toBe(true);
		expect(report.source).toBe("mock");
		const [row] = await deps.db
			.select()
			.from(tryOns)
			.where(eq(tryOns.id, done.id));
		expect(row?.fitObservation?.source).toBe("mock");
		expect(
			(await askAboutTryOn(reportDeps, done.id, "where do the sleeves end"))
				.answer,
		).toContain("sleeves");
	});

	test("each consent may start only so many new try-ons; cached ones are free", async () => {
		deps.perPersonLimit = 1;
		const p = await photo();
		await settle(
			(await startTryOn(deps, { personPhotoId: p.id, garmentId: "blazer" })).id,
		);
		expect(
			(await startTryOn(deps, { personPhotoId: p.id, garmentId: "blazer" }))
				.status,
		).toBe("success");
		expect(
			await codeOf(
				startTryOn(deps, { personPhotoId: p.id, garmentId: "local" }),
			),
		).toBe("PER_PERSON_LIMIT");
	});

	test("deleting removes the photo and results, leaves the ledger, and blocks reuse", async () => {
		const p = await photo();
		const done = await settle(
			(await startTryOn(deps, { personPhotoId: p.id, garmentId: "blazer" })).id,
		);
		expect(await readResult(deps, done.id)).not.toBeNull();

		expect(await deletePersonData(deps, { personPhotoId: p.id })).toEqual({
			deleted: 1,
		});
		expect(await readResult(deps, done.id)).toBeNull();
		expect(await deps.db.select().from(tryOns)).toHaveLength(1);
		expect(
			await codeOf(
				startTryOn(deps, { personPhotoId: p.id, garmentId: "blazer" }),
			),
		).toBe("NOT_FOUND");
		expect(
			await Bun.file(join(deps.storageDir, p.storagePath ?? "")).exists(),
		).toBe(false);
	});

	test("non-images are rejected before anything is uploaded", async () => {
		const consent = await recordConsent(deps, {
			method: "typed",
			statement: "I agree",
			statementVersion: "v1",
		});
		const code = await codeOf(
			savePersonPhoto(deps, {
				consentId: consent.id,
				bytes: new Uint8Array([1, 2, 3]),
			}),
		);
		expect(code).toBe("UNSUPPORTED_IMAGE");
	});
});
