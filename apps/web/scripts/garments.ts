/**
 * Catalog tools. Run from apps/web:
 *
 *   bun run garments seed garments.json            load or update the catalog
 *   bun run garments demo                          load the bundled sample-model try-ons (free)
 *   bun run garments test me.jpg [friend.jpg] --yes  try every untested garment on each photo
 *
 * `test` spends 1 credit per garment per photo in live mode. Only use photos
 * of adults with a signed release.
 */
import "varlock/auto-load";

import { createHash } from "node:crypto";
import { cp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import {
	checkCredits,
	getFitReport,
	getTryOn,
	PipelineError,
	recordConsent,
	savePersonPhoto,
	startTryOn,
} from "@nyx/api/tryon";
import { consents, garments, personPhotos, tryOns } from "@nyx/db/schema/index";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { ENV } from "../src/env";
import { clothsy, db, publicDir, storageDir, vision } from "../src/services";

const deps = {
	db,
	clothsy,
	storageDir,
	publicDir,
	creditFloor: ENV.CLOTHSY_CREDIT_FLOOR,
};

const Garment = z.object({
	id: z.string().regex(/^[a-z0-9-]+$/),
	title: z.string().min(1).max(120),
	imageUrl: z
		.string()
		.regex(/^(https:\/\/|\/)/, "https:// URL or /path under public/"),
	priceCents: z.number().int().optional(),
	currency: z.string().optional(),
	fabric: z.string().optional(),
	fitNotes: z.string().optional(),
	description: z.string().optional(),
});

async function seed(file: string) {
	const list = z.array(Garment).parse(JSON.parse(await readFile(file, "utf8")));
	for (const g of list) {
		await db
			.insert(garments)
			.values(g)
			.onConflictDoUpdate({ target: garments.id, set: g });
	}
	console.log(`Loaded ${list.length} garments.`);
}

/**
 * Load the finished sample-model try-ons from demo/, so a host without a
 * persistent disk still starts with them. Safe to repeat; spends nothing.
 */
async function demo() {
	const rows: (Pick<
		typeof tryOns.$inferSelect,
		"id" | "garmentId" | "title" | "idempotencyKey" | "latencyMs"
	> & { fitObservation: typeof tryOns.$inferSelect.fitObservation })[] =
		JSON.parse(await readFile("demo/tryons.json", "utf8"));
	const model = await readFile(join(publicDir, "samples/model-a.jpg"));

	await db
		.insert(consents)
		.values({
			id: "demo",
			method: "typed",
			statement: "Sample model: an AI-generated photo of no real person.",
			statementVersion: "sample-v1",
			adultAttested: true,
		})
		.onConflictDoNothing();
	await db
		.insert(personPhotos)
		.values({
			id: "demo",
			consentId: "demo",
			sha256: createHash("sha256").update(model).digest("hex"),
		})
		.onConflictDoNothing();
	await cp("demo/results", join(storageDir, "results"), { recursive: true });
	await db
		.insert(tryOns)
		.values(
			rows.map((row) => ({
				...row,
				personPhotoId: "demo",
				status: "success" as const,
				resultPath: `results/${row.id}.jpg`,
			})),
		)
		.onConflictDoNothing();
	console.log(`Loaded ${rows.length} sample try-ons.`);
}

async function test(photos: string[], confirmed: boolean, only?: string) {
	const untested = (
		await db.select().from(garments).where(eq(garments.testStatus, "untested"))
	).filter((g) => !only || g.id === only);
	const cost = untested.length * photos.length;
	console.log(
		`${untested.length} untested garments × ${photos.length} photos = up to ${cost} try-ons.`,
	);
	console.log(
		`Mode: ${ENV.CLOTHSY_MODE}. Balance: ${await checkCredits(deps)} (floor ${deps.creditFloor}).`,
	);
	if (!confirmed) return console.log("Add --yes to run.");

	const consent = await recordConsent(deps, {
		method: "typed",
		statement:
			"Team test photo: an adult with a signed release, or AI-generated with no real person.",
		statementVersion: "team-test-v1",
	});

	for (const file of photos) {
		const photo = await savePersonPhoto(deps, {
			consentId: consent.id,
			bytes: new Uint8Array(await readFile(file)),
		});
		for (const g of untested) {
			let line: string;
			try {
				let row = await startTryOn(deps, {
					personPhotoId: photo.id,
					garmentId: g.id,
				});
				while (row.status === "pending") {
					await sleep(2500);
					row = await getTryOn(deps, row.id);
				}
				line =
					row.status === "success"
						? `ok      ${((row.latencyMs ?? 0) / 1000).toFixed(1)}s  /api/results/${row.id}`
						: `failed  ${row.message}`;
			} catch (error) {
				if (!(error instanceof PipelineError)) throw error;
				if (error.code === "GARMENT_REJECTED") {
					await db
						.update(garments)
						.set({ testStatus: "rejected", active: false })
						.where(eq(garments.id, g.id));
				}
				line = `error   ${error.code}`;
				if (error.code === "CREDIT_FLOOR")
					return console.log("Stopped: credit floor reached.");
			}
			console.log(`${file}  ${g.id.padEnd(28)} ${line}`);
		}
	}
	console.log(
		"\nLook at each result. Mark garments that render badly with test_status='poor' and active=0 (bun run db:studio).",
	);
	console.log("Mark the good ones test_status='ok'.");
}

/**
 * Fit-report evaluation: describe every finished try-on with the configured
 * vision model and print the report beside its image, for a person to rate.
 */
async function report() {
	const done = await db
		.select()
		.from(tryOns)
		.where(eq(tryOns.status, "success"));
	console.log(
		`${done.length} finished try-ons. Vision: ${ENV.VISION_MODE} (${ENV.VISION_MODEL}).\n`,
	);
	for (const row of done) {
		if (!row.resultPath) continue;
		try {
			const r = await getFitReport(
				{ db, storageDir, publicDir, vision },
				row.id,
			);
			console.log(`## ${row.garmentId}  .storage/${row.resultPath}`);
			console.log(`trust: ${r.trust}  source: ${r.source}`);
			console.log(`${r.summary}\n`);
		} catch (error) {
			console.log(
				`## ${row.garmentId}  error: ${error instanceof Error ? error.message : error}\n`,
			);
		}
	}
	console.log(
		"Rate each: is every sentence true of the image? Note any claim that isn't visible.",
	);
}

const [command, ...args] = process.argv.slice(2);
if (command === "seed" && args[0]) await seed(args[0]);
else if (command === "demo") await demo();
else if (command === "report") await report();
else if (command === "test" && args.some((a) => !a.startsWith("--"))) {
	await test(
		args.filter((a) => !a.startsWith("--")),
		args.includes("--yes"),
		args.find((a) => a.startsWith("--only="))?.slice("--only=".length),
	);
} else
	console.log(
		"Usage: bun run garments seed <file.json> | demo | test <photo.jpg>... [--yes] [--only=<garment-id>] | report",
	);
