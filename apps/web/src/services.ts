import { join } from "node:path";

import type { VisionConfig } from "@nyx/api/fit-report";
import { createClothsy } from "@nyx/clothsy";
import { createDb } from "@nyx/db";

import { ENV } from "./env.server";

export const db = createDb(ENV);

/** Server-only Clothsy client. In mock mode it talks to an in-process fake. */
export const clothsy = createClothsy({
	mode: ENV.CLOTHSY_MODE,
	apiKey: ENV.CLOTHSY_API_KEY,
	mock: { latencyMs: ENV.CLOTHSY_MOCK_LATENCY_MS },
});

// shortcut: local disk, which is wiped on Vercel; move to R2/S3 before deploying (Phase 5).
export const storageDir = join(process.cwd(), ".storage");

export const publicDir = join(process.cwd(), "public");

export const vision: VisionConfig =
	ENV.VISION_MODE === "live"
		? {
				mode: "live",
				apiKey: ENV.VISION_API_KEY ?? "",
				baseUrl: ENV.VISION_BASE_URL,
				model: ENV.VISION_MODEL,
			}
		: { mode: "mock" };
