/**
 * A local fake of the Clothsy try-on API, exposed as a `fetch` function.
 *
 * It is handed to the real `clothsy-ai` SDK (see `createClothsy`), so mock and
 * live mode run the exact same SDK code: retries, idempotency, typed errors and
 * polling all behave the same. Shapes, status codes and error codes follow
 * https://clothsyai.fabricvton.com/docs/api/.
 *
 * Test hooks: put one of the `MOCK_TRIGGERS` markers in a try-on `title` to
 * force that outcome.
 */
import { randomUUID } from "node:crypto";

export const MOCK_TRIGGERS = {
	/** 422 PERSON_PHOTO_REJECTED when the try-on is created. */
	rejectPerson: "[mock:reject-person]",
	/** 422 GARMENT_REJECTED when the try-on is created. */
	rejectGarment: "[mock:reject-garment]",
	/** Starts fine, then ends with status "failed" (no credit charged). */
	fail: "[mock:fail]",
} as const;

export type MockServerOptions = {
	/** Starting credit balance. Default 100, the hackathon allowance. */
	initialCredits?: number;
	/** How long a fake try-on stays pending. Default 8000 ms. */
	latencyMs?: number;
	/** How long /tryons/sync waits before answering 202. Default 45 000 ms. */
	syncWaitMs?: number;
	/** Clock override for tests. */
	now?: () => number;
};

type ImageType = "image/jpeg" | "image/png";

type StoredImage = { bytes: Uint8Array; type: ImageType; expiresAt: number };

type StoredTryOn = {
	id: string;
	createdAt: number;
	outcome: "success" | "failed";
	settled: boolean;
	resultUrl: string | null;
};

export type MockServer = {
	fetch: (
		input: string | URL | Request,
		init?: RequestInit,
	) => Promise<Response>;
	/** Current balance, after settling any finished try-ons. */
	credits: () => number;
	/** Number of try-ons that finished successfully (i.e. were charged). */
	charged: () => number;
	reset: () => void;
};

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TTL_MS = 24 * 60 * 60 * 1000;
const WINDOW_MS = 60_000;
const LIMITS = { starts: 12, uploads: 30, polls: 600 } as const;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,128}$/;

/** 1x1 grey PNG, used as the result when the person photo was given by URL. */
const PLACEHOLDER_PNG =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==";

function json(
	status: number,
	body: unknown,
	headers: Record<string, string> = {},
) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json", ...headers },
	});
}

function apiError(
	status: number,
	code: string,
	error: string,
	headers?: Record<string, string>,
) {
	return json(status, { error, code }, headers);
}

function sniffImageType(bytes: Uint8Array): ImageType | null {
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createMockServer(options: MockServerOptions = {}): MockServer {
	const now = options.now ?? Date.now;
	const latencyMs = options.latencyMs ?? 8000;
	const syncWaitMs = options.syncWaitMs ?? 45_000;
	const initialCredits = options.initialCredits ?? 100;

	let credits = initialCredits;
	let charged = 0;
	const images = new Map<string, StoredImage>();
	const tryOns = new Map<string, StoredTryOn>();
	const byIdempotencyKey = new Map<string, string>();
	const windows: Record<keyof typeof LIMITS, number[]> = {
		starts: [],
		uploads: [],
		polls: [],
	};

	/** Sliding one-minute window. Returns Retry-After seconds when over the limit. */
	function overLimit(kind: keyof typeof LIMITS): number | null {
		const t = now();
		const hits = windows[kind].filter((at) => t - at < WINDOW_MS);
		windows[kind] = hits;
		if (hits.length >= LIMITS[kind]) {
			const oldest = hits[0] ?? t;
			return Math.max(1, Math.ceil((oldest + WINDOW_MS - t) / 1000));
		}
		hits.push(t);
		return null;
	}

	function rateLimited(retryAfter: number) {
		return apiError(429, "RATE_LIMITED", "Too many requests.", {
			"retry-after": String(retryAfter),
		});
	}

	/** Lazily finish a try-on once its latency has passed, charging on success. */
	function settle(tryOn: StoredTryOn) {
		if (tryOn.settled || now() - tryOn.createdAt < latencyMs) return;
		tryOn.settled = true;
		if (tryOn.outcome === "success") {
			credits -= 1;
			charged += 1;
		}
	}

	function view(tryOn: StoredTryOn) {
		settle(tryOn);
		if (!tryOn.settled)
			return { id: tryOn.id, status: "pending", resultUrl: null };
		if (tryOn.outcome === "failed") {
			return {
				id: tryOn.id,
				status: "failed",
				resultUrl: null,
				message: "That try-on did not finish. Your credit has been returned.",
			};
		}
		return { id: tryOn.id, status: "success", resultUrl: tryOn.resultUrl };
	}

	function resolveImage(id: unknown): StoredImage | null {
		if (typeof id !== "string") return null;
		const image = images.get(id);
		if (!image || image.expiresAt <= now()) return null;
		return image;
	}

	async function handleUpload(req: Request) {
		const retryAfter = overLimit("uploads");
		if (retryAfter) return rateLimited(retryAfter);

		const form = await req.formData().catch(() => null);
		const file = form?.get("file");
		if (!file || typeof file === "string") {
			return apiError(
				400,
				"UNSUPPORTED_IMAGE",
				"Send the image as a multipart field named `file`.",
			);
		}
		const bytes = new Uint8Array(await file.arrayBuffer());
		if (bytes.byteLength > MAX_IMAGE_BYTES) {
			return apiError(413, "IMAGE_TOO_LARGE", "Images can be at most 4 MB.");
		}
		const type = sniffImageType(bytes);
		if (!type)
			return apiError(
				400,
				"UNSUPPORTED_IMAGE",
				"The file isn't a JPEG or PNG.",
			);

		const id = `img_mock_${randomUUID()}`;
		const expiresAt = now() + IMAGE_TTL_MS;
		images.set(id, { bytes, type, expiresAt });
		return json(201, { id, expiresAt: new Date(expiresAt).toISOString() });
	}

	async function handleCreate(req: Request, sync: boolean) {
		const key = req.headers.get("idempotency-key");
		if (!key || !IDEMPOTENCY_KEY.test(key)) {
			return apiError(
				400,
				"MISSING_IDEMPOTENCY_KEY",
				"Send an Idempotency-Key of 8–128 letters, digits, _ or -.",
			);
		}

		// A key that was already used returns the original try-on, never a new charge.
		const existingId = byIdempotencyKey.get(key);
		const existing = existingId ? tryOns.get(existingId) : undefined;
		if (existing)
			return sync ? finishSync(existing) : json(202, created(existing));

		const body = (await req.json().catch(() => null)) as Record<
			string,
			unknown
		> | null;
		if (!body)
			return apiError(400, "INVALID_REQUEST", "The body must be JSON.");
		if (body.consent !== true) {
			return apiError(
				403,
				"CONSENT_REQUIRED",
				"Send consent: true once the person has agreed.",
			);
		}

		const imageCheck = checkSources(body);
		if (imageCheck) return imageCheck;
		const person = body.personImageId ? resolveImage(body.personImageId) : null;

		if (credits <= 0)
			return apiError(
				402,
				"INSUFFICIENT_CREDITS",
				"The account has no credits left.",
			);

		const title = typeof body.title === "string" ? body.title : "";
		if (title.length > 120)
			return apiError(
				400,
				"INVALID_REQUEST",
				"title can be at most 120 characters.",
			);
		if (title.includes(MOCK_TRIGGERS.rejectPerson)) {
			return apiError(
				422,
				"PERSON_PHOTO_REJECTED",
				"Please use a clear photo of one adult person.",
			);
		}
		if (title.includes(MOCK_TRIGGERS.rejectGarment)) {
			return apiError(
				422,
				"GARMENT_REJECTED",
				"This item isn't available for virtual try-on.",
			);
		}

		const retryAfter = overLimit("starts");
		if (retryAfter) return rateLimited(retryAfter);

		const tryOn: StoredTryOn = {
			id: randomUUID(),
			createdAt: now(),
			outcome: title.includes(MOCK_TRIGGERS.fail) ? "failed" : "success",
			settled: false,
			// Echo the person photo back so the UI has something real-looking to show.
			resultUrl: person
				? `data:${person.type};base64,${Buffer.from(person.bytes).toString("base64")}`
				: `data:image/png;base64,${PLACEHOLDER_PNG}`,
		};
		tryOns.set(tryOn.id, tryOn);
		byIdempotencyKey.set(key, tryOn.id);
		return sync ? finishSync(tryOn) : json(202, created(tryOn));
	}

	function checkSources(body: Record<string, unknown>): Response | null {
		for (const role of ["person", "garment"] as const) {
			const url = body[`${role}ImageUrl`];
			const id = body[`${role}ImageId`];
			if ((url === undefined) === (id === undefined)) {
				return apiError(
					400,
					"INVALID_REQUEST",
					`Send exactly one of ${role}ImageUrl or ${role}ImageId.`,
				);
			}
			if (url !== undefined) {
				let parsed: URL | null = null;
				try {
					parsed = new URL(String(url));
				} catch {}
				if (parsed?.protocol !== "https:" || parsed.port !== "") {
					return apiError(
						400,
						"INVALID_IMAGE_URL",
						`${role}ImageUrl must be a public HTTPS URL.`,
					);
				}
			} else if (!resolveImage(id)) {
				return apiError(
					400,
					"INVALID_IMAGE_ID",
					`${role}ImageId is unknown or older than 24 hours.`,
				);
			}
		}
		return null;
	}

	function created(tryOn: StoredTryOn) {
		return {
			id: tryOn.id,
			status: "pending",
			pollUrl: `/api/v1/tryons/${tryOn.id}`,
		};
	}

	async function finishSync(tryOn: StoredTryOn) {
		const remaining = tryOn.createdAt + latencyMs - now();
		if (remaining > syncWaitMs) {
			await sleep(syncWaitMs);
			return json(202, created(tryOn));
		}
		if (remaining > 0) await sleep(remaining);
		return json(200, view(tryOn));
	}

	function handleRetrieve(id: string) {
		const retryAfter = overLimit("polls");
		if (retryAfter) return rateLimited(retryAfter);
		const tryOn = tryOns.get(id);
		if (!tryOn)
			return apiError(
				404,
				"NOT_FOUND",
				"No try-on with that id belongs to this account.",
			);
		return json(200, view(tryOn));
	}

	function settleAll() {
		for (const tryOn of tryOns.values()) settle(tryOn);
	}

	async function mockFetch(
		input: string | URL | Request,
		init?: RequestInit,
	): Promise<Response> {
		const req =
			input instanceof Request
				? new Request(input, init)
				: new Request(String(input), init);
		if (!req.headers.get("authorization")?.startsWith("Bearer ")) {
			return apiError(
				401,
				"INVALID_API_KEY",
				"The API key is missing, malformed or revoked.",
			);
		}
		const path = new URL(req.url).pathname.replace(/^\/api\/v1/, "");

		if (req.method === "POST" && path === "/images") return handleUpload(req);
		if (req.method === "POST" && path === "/tryons")
			return handleCreate(req, false);
		if (req.method === "POST" && path === "/tryons/sync")
			return handleCreate(req, true);
		if (req.method === "GET" && path.startsWith("/tryons/")) {
			return handleRetrieve(decodeURIComponent(path.slice("/tryons/".length)));
		}
		if (req.method === "GET" && path === "/account") {
			settleAll();
			return json(200, { credits, scope: "account" });
		}
		return apiError(404, "NOT_FOUND", "No endpoint at that path.");
	}

	return {
		fetch: mockFetch,
		credits: () => {
			settleAll();
			return credits;
		},
		charged: () => {
			settleAll();
			return charged;
		},
		reset: () => {
			credits = initialCredits;
			charged = 0;
			images.clear();
			tryOns.clear();
			byIdempotencyKey.clear();
			for (const kind of Object.keys(windows) as (keyof typeof LIMITS)[])
				windows[kind] = [];
		},
	};
}
