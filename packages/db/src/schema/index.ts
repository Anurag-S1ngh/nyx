import { sql } from "drizzle-orm";
import {
	index,
	integer,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

const id = () =>
	text("id")
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
	integer("created_at", { mode: "timestamp_ms" })
		.notNull()
		.default(sql`(unixepoch() * 1000)`);

/**
 * Every agreement to process a photo. Nothing is uploaded to Clothsy without a
 * row here, and a revoked consent stops all further use of its photos.
 */
export const consents = sqliteTable("consents", {
	id: id(),
	/** How the person agreed. */
	method: text("method", { enum: ["spoken", "typed"] }).notNull(),
	/** The exact wording they agreed to, so it can be shown back later. */
	statement: text("statement").notNull(),
	statementVersion: text("statement_version").notNull(),
	adultAttested: integer("adult_attested", { mode: "boolean" }).notNull(),
	/** SHA-256 of the spoken-consent recording, when there is one. */
	audioSha256: text("audio_sha256"),
	createdAt: createdAt(),
	revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
});

/** A shopper photo, and its Clothsy upload id (valid for 24 hours). */
export const personPhotos = sqliteTable(
	"person_photos",
	{
		id: id(),
		consentId: text("consent_id")
			.notNull()
			.references(() => consents.id),
		/** SHA-256 of the processed JPEG; part of the try-on cache key. */
		sha256: text("sha256").notNull(),
		/** Where our processed copy lives, so it can be re-uploaded after the id expires. */
		storagePath: text("storage_path"),
		/** Opaque `img_…` id, up to 600 characters. Store as received. */
		clothsyImageId: text("clothsy_image_id"),
		clothsyImageExpiresAt: integer("clothsy_image_expires_at", {
			mode: "timestamp_ms",
		}),
		width: integer("width"),
		height: integer("height"),
		bytes: integer("bytes"),
		createdAt: createdAt(),
		deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
	},
	(t) => [index("person_photos_sha256_idx").on(t.sha256)],
);

/** The curated catalog. Only garments that pass testing are shown. */
export const garments = sqliteTable("garments", {
	/** Readable slug, e.g. "navy-wool-blazer". */
	id: text("id").primaryKey(),
	/** Sent to Clothsy as `title` (≤120 chars); it improves placement. */
	title: text("title").notNull(),
	/** Public HTTPS URL (no redirects), or a path under the web app's public/ folder. JPEG or PNG ≤4 MB. */
	imageUrl: text("image_url").notNull(),
	priceCents: integer("price_cents"),
	currency: text("currency").default("USD"),
	fabric: text("fabric"),
	/** Written for listening: how it's cut and how it's meant to fit. */
	fitNotes: text("fit_notes"),
	description: text("description"),
	/** Outcome of the garment test run. */
	testStatus: text("test_status", {
		enum: ["untested", "ok", "poor", "rejected"],
	})
		.notNull()
		.default("untested"),
	active: integer("active", { mode: "boolean" }).notNull().default(true),
	createdAt: createdAt(),
});

/**
 * One row per try-on we ask Clothsy for. Also the credit ledger: a row with
 * status "success" cost one credit; everything else cost nothing.
 */
export const tryOns = sqliteTable(
	"try_ons",
	{
		id: id(),
		/** Cache key: hash(person photo, garment, title). Failed rows get a "-failed-<id>" suffix. */
		idempotencyKey: text("idempotency_key").notNull(),
		personPhotoId: text("person_photo_id")
			.notNull()
			.references(() => personPhotos.id),
		garmentId: text("garment_id")
			.notNull()
			.references(() => garments.id),
		title: text("title"),
		clothsyTryOnId: text("clothsy_try_on_id"),
		status: text("status", {
			enum: ["queued", "pending", "success", "failed", "error"],
		})
			.notNull()
			.default("queued"),
		/** Clothsy error code when the request itself failed, e.g. PERSON_PHOTO_REJECTED. */
		errorCode: text("error_code"),
		message: text("message"),
		/** Our copy of the result; Clothsy's resultUrl dies after 24 hours. */
		resultPath: text("result_path"),
		/** Vision-model observation of the result (JSON), made on first request. */
		fitObservation: text("fit_observation", { mode: "json" }).$type<{
			source: "mock" | "model";
			model?: string;
			observation: unknown;
		}>(),
		startedAt: integer("started_at", { mode: "timestamp_ms" }),
		completedAt: integer("completed_at", { mode: "timestamp_ms" }),
		latencyMs: integer("latency_ms"),
		createdAt: createdAt(),
	},
	(t) => [
		uniqueIndex("try_ons_idempotency_key_idx").on(t.idempotencyKey),
		index("try_ons_status_idx").on(t.status),
	],
);

/** Balance readings from GET /account, for the credit meter and hard stop. */
export const creditSnapshots = sqliteTable("credit_snapshots", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	credits: integer("credits").notNull(),
	scope: text("scope"),
	checkedAt: integer("checked_at", { mode: "timestamp_ms" })
		.notNull()
		.default(sql`(unixepoch() * 1000)`),
});
