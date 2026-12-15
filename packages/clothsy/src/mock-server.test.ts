import { describe, expect, test } from "bun:test";
import {
	Clothsy,
	RateLimitError,
	TryOnFailedError,
	ValidationError,
} from "clothsy-ai";

import {
	createMockServer,
	MOCK_TRIGGERS,
	type MockServerOptions,
} from "./mock-server";

// Only the magic bytes matter to the mock.
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const GARMENT_URL = "https://cdn.example.com/denim-jacket.jpg";

function setup(options: MockServerOptions = {}) {
	const server = createMockServer({ latencyMs: 30, ...options });
	const clothsy = new Clothsy({
		apiKey: "clothsy_mock_key",
		fetch: server.fetch,
		maxRetries: 0,
	});
	return { server, clothsy };
}

async function startTryOn(
	clothsy: Clothsy,
	title = "Cropped denim jacket",
	idempotencyKey?: string,
) {
	const photo = await clothsy.images.upload(JPEG, {
		contentType: "image/jpeg",
	});
	return clothsy.tryons.create({
		person: { imageId: photo.id },
		garment: { url: GARMENT_URL },
		title,
		consent: true,
		idempotencyKey,
	});
}

describe("mock Clothsy server", () => {
	test("upload → create → poll succeeds and charges one credit", async () => {
		const { server, clothsy } = setup();
		const created = await startTryOn(clothsy);
		expect(created.status).toBe("pending");
		expect(await clothsy.account.credits()).toBe(100);

		const done = await clothsy.tryons.waitFor(created.id, { intervalMs: 10 });
		expect(done.status).toBe("success");
		expect(done.resultUrl.startsWith("data:image/jpeg;base64,")).toBe(true);
		expect(server.charged()).toBe(1);
		expect(await clothsy.account.credits()).toBe(99);
	});

	test("the result URL can be downloaded like a real one", async () => {
		const { clothsy } = setup();
		const done = await clothsy.tryons.waitFor((await startTryOn(clothsy)).id, {
			intervalMs: 10,
		});
		const bytes = new Uint8Array(
			await (await fetch(done.resultUrl)).arrayBuffer(),
		);
		expect(bytes).toEqual(JPEG);
	});

	test("run() uses the sync endpoint and returns the finished image", async () => {
		const { clothsy } = setup();
		const photo = await clothsy.images.upload(JPEG, {
			contentType: "image/jpeg",
		});
		const done = await clothsy.tryons.run({
			person: { imageId: photo.id },
			garment: { url: GARMENT_URL },
			consent: true,
		});
		expect(done.status).toBe("success");
	});

	test("reusing an idempotency key returns the same try-on and never charges twice", async () => {
		const { server, clothsy } = setup();
		const first = await startTryOn(clothsy, "Linen shirt", "click-123456");
		const again = await startTryOn(clothsy, "Linen shirt", "click-123456");
		expect(again.id).toBe(first.id);
		await clothsy.tryons.waitFor(first.id, { intervalMs: 10 });
		expect(server.charged()).toBe(1);
	});

	test("rejection triggers surface as typed SDK errors", async () => {
		const { clothsy } = setup();
		for (const [trigger, code] of [
			[MOCK_TRIGGERS.rejectPerson, "PERSON_PHOTO_REJECTED"],
			[MOCK_TRIGGERS.rejectGarment, "GARMENT_REJECTED"],
		] as const) {
			const error = await startTryOn(clothsy, `Dress ${trigger}`).catch(
				(e: unknown) => e,
			);
			expect(error).toBeInstanceOf(ValidationError);
			expect((error as ValidationError).code).toBe(code);
			expect((error as ValidationError).status).toBe(422);
		}
	});

	test("a failed try-on is refunded", async () => {
		const { server, clothsy } = setup();
		const created = await startTryOn(clothsy, `Dress ${MOCK_TRIGGERS.fail}`);
		const error = await clothsy.tryons
			.waitFor(created.id, { intervalMs: 10 })
			.catch((e: unknown) => e);
		expect(error).toBeInstanceOf(TryOnFailedError);
		expect(server.charged()).toBe(0);
		expect(server.credits()).toBe(100);
	});

	test("non-image uploads and expired ids are rejected", async () => {
		const { clothsy } = setup();
		const bad = await clothsy.images
			.upload(new Uint8Array([1, 2, 3, 4]), { contentType: "image/png" })
			.catch((e: unknown) => e);
		expect((bad as ValidationError).code).toBe("UNSUPPORTED_IMAGE");

		const missing = await clothsy.tryons
			.create({
				person: { imageId: "img_nope" },
				garment: { url: GARMENT_URL },
				consent: true,
			})
			.catch((e: unknown) => e);
		expect((missing as ValidationError).code).toBe("INVALID_IMAGE_ID");
	});

	test("the 13th try-on start in a minute is rate limited", async () => {
		const { clothsy } = setup();
		for (let i = 0; i < 12; i++) await startTryOn(clothsy, `Shirt ${i}`);
		const error = await startTryOn(clothsy, "Shirt 13").catch(
			(e: unknown) => e,
		);
		expect(error).toBeInstanceOf(RateLimitError);
		expect((error as RateLimitError).retryAfter).toBeGreaterThan(0);
	});

	test("an empty account answers 402 INSUFFICIENT_CREDITS", async () => {
		const { clothsy } = setup({ initialCredits: 0 });
		const error = await startTryOn(clothsy).catch((e: unknown) => e);
		expect((error as ValidationError).code).toBe("INSUFFICIENT_CREDITS");
	});
});
