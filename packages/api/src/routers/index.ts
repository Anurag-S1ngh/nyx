import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { garments } from "@nyx/db/schema/index";
import { ORPCError, type RouterClient } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { publicProcedure } from "../index";
import {
	askAboutTryOn,
	deletePersonData,
	getFitReport,
	getTryOn,
	PipelineError,
	recordConsent,
	savePersonPhoto,
	startTryOn,
	type TryOnRow,
} from "../tryon";

/** PipelineErrors reach the browser as typed oRPC errors with a speakable message. */
async function run<T>(fn: () => Promise<T>): Promise<T> {
	try {
		return await fn();
	} catch (error) {
		if (!(error instanceof PipelineError)) throw error;
		const status =
			error.code === "NOT_FOUND"
				? "NOT_FOUND"
				: error.code === "RATE_LIMITED"
					? "TOO_MANY_REQUESTS"
					: "BAD_REQUEST";
		throw new ORPCError(status, {
			message: error.message,
			data: { code: error.code, retryAfter: error.retryAfter },
		});
	}
}

/** What the browser sees of a try-on. Never exposes storage paths or Clothsy ids. */
const view = (row: TryOnRow) => ({
	id: row.id,
	garmentId: row.garmentId,
	status: row.status,
	errorCode: row.errorCode,
	message: row.message,
	resultUrl: row.status === "success" ? `/api/results/${row.id}` : null,
	latencyMs: row.latencyMs,
});

export const appRouter = {
	healthCheck: publicProcedure.handler(() => {
		return "OK";
	}),

	/** Which Clothsy backend is in use and how many credits are left. Free to call. */
	clothsyStatus: publicProcedure.handler(async ({ context }) => {
		const credits = await context.clothsy.account.credits();
		return {
			mode: context.clothsyMode,
			credits,
			creditFloor: context.creditFloor,
			canStartTryOn: credits > context.creditFloor,
		};
	}),

	garments: publicProcedure.handler(({ context }) =>
		context.db
			.select({
				id: garments.id,
				title: garments.title,
				priceCents: garments.priceCents,
				currency: garments.currency,
				fabric: garments.fabric,
				fitNotes: garments.fitNotes,
				description: garments.description,
				imageUrl: garments.imageUrl,
			})
			.from(garments)
			.where(eq(garments.active, true)),
	),

	recordConsent: publicProcedure
		.input(
			z.object({
				method: z.enum(["spoken", "typed"]),
				statement: z.string().min(1),
				statementVersion: z.string().min(1),
				adult: z.literal(true),
				audioSha256: z
					.string()
					.regex(/^[a-f0-9]{64}$/)
					.optional(),
			}),
		)
		.handler(async ({ context, input: { adult: _adult, ...consent } }) => {
			const row = await recordConsent(context, consent);
			return { consentId: row.id };
		}),

	uploadPhoto: publicProcedure
		.input(
			z.object({
				consentId: z.string().uuid(),
				photo: z.file().max(4 * 1024 * 1024),
			}),
		)
		.handler(({ context, input }) =>
			run(async () => {
				const bytes = new Uint8Array(await input.photo.arrayBuffer());
				const row = await savePersonPhoto(context, {
					consentId: input.consentId,
					bytes,
				});
				return { personPhotoId: row.id };
			}),
		),

	/**
	 * The synthetic sample model (no real person). Its try-ons are cached by
	 * photo, so once pre-rendered they cost nothing: this is the judges' replay mode.
	 */
	sampleModel: publicProcedure.handler(({ context }) =>
		run(async () => {
			const consent = await recordConsent(context, {
				method: "typed",
				statement: "Sample model: an AI-generated photo of no real person.",
				statementVersion: "sample-v1",
			});
			const bytes = new Uint8Array(
				await readFile(join(context.publicDir, "samples/model-a.jpg")),
			);
			const row = await savePersonPhoto(context, {
				consentId: consent.id,
				bytes,
			});
			return { personPhotoId: row.id, previewUrl: "/samples/model-a.jpg" };
		}),
	),

	/** Delete a photo and its try-ons, and withdraw consent. */
	deleteMyData: publicProcedure
		.input(
			z.object({
				personPhotoId: z.string().uuid().optional(),
				consentId: z.string().uuid().optional(),
			}),
		)
		.handler(({ context, input }) =>
			run(() => deletePersonData(context, input)),
		),

	startTryOn: publicProcedure
		.input(
			z.object({
				personPhotoId: z.string().uuid(),
				garmentId: z.string().min(1),
			}),
		)
		.handler(({ context, input }) =>
			run(async () => view(await startTryOn(context, input))),
		),

	/** The spoken fit report for a finished try-on. Asks the vision model once, then cached. */
	fitReport: publicProcedure
		.input(z.object({ tryOnId: z.string().uuid() }))
		.handler(({ context, input }) =>
			run(() => getFitReport(context, input.tryOnId)),
		),

	/** Answer a follow-up question from the stored report. Costs no credits. */
	askAboutTryOn: publicProcedure
		.input(
			z.object({
				tryOnId: z.string().uuid(),
				question: z.string().min(1).max(300),
			}),
		)
		.handler(({ context, input }) =>
			run(() => askAboutTryOn(context, input.tryOnId, input.question)),
		),

	/** Poll every 2.5 s until status is success, failed or error. */
	getTryOn: publicProcedure
		.input(z.object({ id: z.string().uuid() }))
		.handler(({ context, input }) =>
			run(async () => view(await getTryOn(context, input.id))),
		),
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
