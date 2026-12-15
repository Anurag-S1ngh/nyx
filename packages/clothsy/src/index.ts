import { Clothsy } from "clothsy-ai";

import {
	createMockServer,
	type MockServer,
	type MockServerOptions,
} from "./mock-server";

export type {
	CompletedTryOn,
	CreatedTryOn,
	CreateTryOnParams,
	ImageSource,
	TryOn,
	TryOnStatus,
	UploadedImage,
} from "clothsy-ai";
export {
	AuthenticationError,
	Clothsy,
	ClothsyError,
	ConnectionError,
	InsufficientCreditsError,
	RateLimitError,
	ServerError,
	TryOnFailedError,
	TryOnTimeoutError,
	ValidationError,
} from "clothsy-ai";
export {
	createMockServer,
	MOCK_TRIGGERS,
	type MockServer,
	type MockServerOptions,
} from "./mock-server";

export type ClothsyMode = "mock" | "live";

export type CreateClothsyOptions = {
	mode: ClothsyMode;
	/** Required in live mode. Never expose it to the browser. */
	apiKey?: string;
	/** Mock mode only. */
	mock?: MockServerOptions;
};

// One fake server per process, so its state survives Next.js hot reloads.
const globalForMock = globalThis as { __nyxClothsyMock?: MockServer };

/** The shared mock server, for inspecting or resetting it in mock mode. */
export function getMockServer(options?: MockServerOptions): MockServer {
	globalForMock.__nyxClothsyMock ??= createMockServer(options);
	return globalForMock.__nyxClothsyMock;
}

/**
 * Build a Clothsy SDK client. In mock mode the real SDK talks to an in-process
 * fake of the API, so no key or credits are needed.
 */
export function createClothsy(options: CreateClothsyOptions): Clothsy {
	if (options.mode === "live") {
		if (!options.apiKey)
			throw new Error("CLOTHSY_API_KEY is required when CLOTHSY_MODE=live.");
		return new Clothsy({ apiKey: options.apiKey });
	}
	return new Clothsy({
		apiKey: "clothsy_mock_key",
		fetch: getMockServer(options.mock).fetch,
	});
}
