import { describe, expect, test } from "bun:test";

import {
	answerQuestion,
	composeReport,
	type FitObservation,
	observeFit,
} from "./fit-report";

const high = <T extends string>(value: T) => ({
	value,
	confidence: "high" as const,
});

const base: FitObservation = {
	garmentVisible: true,
	shoulderSeam: high("at_shoulder"),
	sleeveEnd: high("wrist"),
	hem: high("hip"),
	chest: high("close"),
	waist: high("close"),
	hips: high("relaxed"),
	drape: high("structured"),
	strain: high("none"),
	fidelity: {
		colour: high("matches"),
		neckline: high("matches"),
		length: high("matches"),
		pattern: high("not_applicable"),
	},
};

const garment = {
	title: "Navy wool blazer",
	fabric: "Wool blend with a light lining.",
	fitNotes: "Tailored through the waist.",
	description: "Single-breasted with two buttons.",
	priceCents: 12900,
	currency: "USD",
};

describe("composeReport", () => {
	test("describes only what was observed, grouping the body areas", () => {
		const r = composeReport(base, garment.title);
		expect(r.trust).toBe(true);
		expect(r.summary).toBe(
			"The shoulder seams sit on your shoulders. The sleeves end at your wrist bone. The hem lands at your hip. It's close at the chest and waist, and relaxed at the hips. The fabric holds its shape. This is an AI preview, so the real fit may differ.",
		);
	});

	test("says what it can't tell, and flags medium confidence", () => {
		const r = composeReport(
			{
				...base,
				hips: { value: "cant_tell", confidence: "low" },
				hem: { value: "knee", confidence: "low" },
				sleeveEnd: { value: "elbow", confidence: "medium" },
			},
			garment.title,
		);
		expect(r.summary).not.toContain("knee");
		expect(r.summary).toContain(
			"I can't tell the length and hips from this picture.",
		);
		expect(r.summary).toContain("I'm less sure about the sleeves.");
	});

	test("refuses to describe a try-on that doesn't match the product photo", () => {
		const r = composeReport(
			{
				...base,
				fidelity: {
					...base.fidelity,
					colour: high("differs"),
					neckline: high("differs"),
				},
			},
			garment.title,
		);
		expect(r.trust).toBe(false);
		expect(r.sentences).toHaveLength(0);
		expect(r.summary).toStartWith(
			"Don't judge the fit from this one. The colour and neckline don't match",
		);
	});

	test("a low-confidence mismatch doesn't block the report", () => {
		const r = composeReport(
			{
				...base,
				fidelity: {
					...base.fidelity,
					colour: { value: "differs", confidence: "low" },
				},
			},
			garment.title,
		);
		expect(r.trust).toBe(true);
	});

	test("an invisible garment gets no fit description", () => {
		const r = composeReport({ ...base, garmentVisible: false }, garment.title);
		expect(r.trust).toBe(false);
		expect(r.summary).toContain("can't see the Navy wool blazer clearly");
	});
});

describe("answerQuestion", () => {
	const ask = (q: string, obs = base) => answerQuestion(obs, garment, q);

	test("answers fit questions from the observation", () => {
		expect(ask("Is it tight at the waist?")).toBe("At the waist, it's close.");
		expect(ask("Where do the sleeves end?")).toBe(
			"The sleeves end at your wrist bone.",
		);
		expect(ask("Does it fit at the shoulders?")).toBe(
			"The shoulder seams sit on your shoulders.",
		);
		expect(ask("How long is it?")).toBe("The hem lands at your hip.");
		expect(ask("Can I tuck it in?")).toStartWith("Probably yes");
	});

	test("attributes shop data to the shop", () => {
		expect(ask("What's the fabric?")).toBe(
			"The shop says: Wool blend with a light lining.",
		);
		expect(ask("How much is it?")).toBe("It costs $129.00.");
		expect(ask("Read me the size chart")).toContain(
			"Nyx doesn't have a size chart",
		);
	});

	test("never answers fit questions about an untrusted render", () => {
		const bad = {
			...base,
			fidelity: { ...base.fidelity, length: high("differs") },
		};
		expect(ask("Is it tight at the waist?", bad)).toStartWith(
			"Don't judge the fit",
		);
		expect(ask("How much is it?", bad)).toBe("It costs $129.00.");
	});

	test("says when it can't tell, and offers help for anything else", () => {
		expect(
			ask("Is it loose at the hips?", {
				...base,
				hips: { value: "cant_tell", confidence: "low" },
			}),
		).toBe("I can't tell the hips from this picture.");
		expect(ask("Will it go with my red shoes?")).toStartWith(
			"I can answer about",
		);
	});
});

describe("observeFit (live)", () => {
	test("sends both images with a JSON schema and parses a fenced reply", async () => {
		let sent:
			| {
					model: string;
					response_format: { type: string };
					messages: { content: unknown }[];
			  }
			| undefined;
		const fakeFetch = (async (_url: string, init: RequestInit) => {
			sent = JSON.parse(String(init.body));
			return Response.json({
				choices: [
					{
						message: { content: `\`\`\`json\n${JSON.stringify(base)}\n\`\`\`` },
					},
				],
			});
		}) as unknown as typeof fetch;
		const obs = await observeFit(
			{
				mode: "live",
				apiKey: "k",
				baseUrl: "https://vision.example/v1/",
				model: "m",
				fetch: fakeFetch,
			},
			{
				garmentTitle: "Navy wool blazer",
				product: { bytes: new Uint8Array([1]), type: "image/jpeg" },
				result: { bytes: new Uint8Array([2]), type: "image/jpeg" },
				fitNotes: "Must not be sent",
			},
		);
		expect(obs).toEqual(base);
		expect(sent?.model).toBe("m");
		expect(sent?.response_format.type).toBe("json_schema");
		const body = JSON.stringify(sent?.messages);
		expect(body.match(/data:image\/jpeg;base64/g)).toHaveLength(2);
		expect(body).not.toContain("Must not be sent");
	});

	test("rejects a reply that doesn't fit the schema", async () => {
		const fakeFetch = (async () =>
			Response.json({
				choices: [{ message: { content: '{"garmentVisible": "yes"}' } }],
			})) as unknown as typeof fetch;
		const call = observeFit(
			{
				mode: "live",
				apiKey: "k",
				baseUrl: "https://x",
				model: "m",
				fetch: fakeFetch,
			},
			{
				garmentTitle: "x",
				product: { bytes: new Uint8Array(), type: "image/jpeg" },
				result: { bytes: new Uint8Array(), type: "image/jpeg" },
			},
		);
		expect(call).rejects.toThrow();
	});
});

test("observeFit retries once when the model is overloaded", async () => {
	let calls = 0;
	const fakeFetch = (async () => {
		calls++;
		if (calls === 1) return new Response("busy", { status: 503 });
		return Response.json({
			choices: [{ message: { content: JSON.stringify(base) } }],
		});
	}) as unknown as typeof fetch;
	const obs = await observeFit(
		{
			mode: "live",
			apiKey: "k",
			baseUrl: "https://x",
			model: "m",
			fetch: fakeFetch,
		},
		{
			garmentTitle: "x",
			product: { bytes: new Uint8Array(), type: "image/jpeg" },
			result: { bytes: new Uint8Array(), type: "image/jpeg" },
		},
	);
	expect(obs).toEqual(base);
	expect(calls).toBe(2);
});

test("observeFit falls back to a second model when the first is out of quota", async () => {
	const models: string[] = [];
	const fakeFetch = (async (_url: string, init: RequestInit) => {
		const model = JSON.parse(String(init.body)).model as string;
		models.push(model);
		if (model === "main") return new Response("quota", { status: 429 });
		return Response.json({
			choices: [{ message: { content: JSON.stringify(base) } }],
		});
	}) as unknown as typeof fetch;
	const obs = await observeFit(
		{
			mode: "live",
			apiKey: "k",
			baseUrl: "https://x",
			model: "main",
			fallbackModel: "lite",
			fetch: fakeFetch,
		},
		{
			garmentTitle: "x",
			product: { bytes: new Uint8Array(), type: "image/jpeg" },
			result: { bytes: new Uint8Array(), type: "image/jpeg" },
		},
	);
	expect(obs).toEqual(base);
	expect(models).toEqual(["main", "main", "lite"]);
});
