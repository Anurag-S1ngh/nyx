/**
 * The fit report: what a vision model can actually see in a try-on, turned
 * into sentences from fixed templates so it can never claim more than the
 * observation says.
 *
 * The model fills a closed schema (every field allows "cant_tell" and carries
 * a confidence). It is shown the product photo and the result, plus the
 * garment's name, but not the shop's fit notes, so it can't parrot them.
 */
import { z } from "zod";

const confidence = z.enum(["high", "medium", "low"]);
const field = <const T extends readonly [string, ...string[]]>(values: T) =>
	z.object({ value: z.enum([...values, "cant_tell"]), confidence });

const closeness = ["close", "relaxed", "loose"] as const;
const match = ["matches", "differs", "not_applicable"] as const;

export const FitObservation = z.object({
	garmentVisible: z
		.boolean()
		.describe(
			"Is the garment from image 1 clearly worn by the person in image 2?",
		),
	shoulderSeam: field([
		"at_shoulder",
		"past_shoulder",
		"inside_shoulder",
		"no_shoulder_seam",
	]),
	sleeveEnd: field([
		"sleeveless",
		"upper_arm",
		"elbow",
		"three_quarter",
		"wrist",
		"past_wrist",
	]),
	hem: field([
		"above_waist",
		"waist",
		"hip",
		"upper_thigh",
		"above_knee",
		"knee",
		"below_knee",
		"mid_calf",
		"ankle",
	]),
	chest: field(closeness),
	waist: field(closeness),
	hips: field(closeness),
	drape: field(["structured", "soft", "flowing"]),
	strain: field(["none", "some", "pulling"]).describe(
		"Visible pulling or tension creases from tightness",
	),
	fidelity: z
		.object({
			colour: field(match),
			neckline: field(match).describe("Collar or neckline shape"),
			length: field(match).describe(
				"Garment length relative to its own proportions",
			),
			pattern: field(match).describe(
				"Print, stripes or texture; not_applicable for plain garments",
			),
		})
		.describe("Does the garment in image 2 match the product in image 1?"),
});
export type FitObservation = z.infer<typeof FitObservation>;

export const VISION_PROMPT = `You check AI virtual try-on images for a blind shopper. Image 1 is the product photo. Image 2 is an AI-generated try-on of that product on a person.

Report only what you can see in image 2. Never guess from what the garment "usually" looks like.
- If something is hidden, cropped, blurry or ambiguous, answer "cant_tell".
- confidence: "high" only when it is plainly visible; "medium" when visible but not crisp; "low" otherwise.
- Hem: where the garment's bottom edge falls on this person's body. Landmarks: waist = at the navel or the top of the trousers' waistband; hip = clearly below the waistband, over the widest part of the hips; upper_thigh = below the crotch; above_knee = a hand's width above the kneecap; knee = at the kneecap; below_knee = between the kneecap and the middle of the calf; mid_calf = halfway between knee and ankle; ankle = at the ankle bone. Pick the nearest landmark; if it sits between two, pick the higher one and use confidence "medium".
- chest/waist/hips: "close" = follows the body, "relaxed" = some ease, "loose" = clearly away from the body. "cant_tell" if that area is not covered by the garment.
- fidelity: compare the garment in image 2 against image 1. "differs" when colour, neckline, length or pattern visibly changed. Be strict: a different shade, a different collar, a missing print or a much shorter or longer garment is "differs".
Return JSON only.`;

export type FitSentence = {
	aspect: string;
	text: string;
	confidence: "high" | "medium";
};

export type FitReport = {
	/** False when the picture shouldn't be trusted; then only `summary` is meaningful. */
	trust: boolean;
	summary: string;
	sentences: FitSentence[];
	/** Aspects the model couldn't see (low confidence or cant_tell). */
	cantTell: string[];
	/** Aspects that differ from the product photo. */
	differs: string[];
};

const SHOULDER: Record<string, string> = {
	at_shoulder: "The shoulder seams sit on your shoulders.",
	past_shoulder:
		"The shoulder seams sit past your shoulders, so it's a relaxed, dropped-shoulder fit.",
	inside_shoulder:
		"The shoulder seams sit inside your shoulders, so it may feel tight across them.",
};
const SLEEVE: Record<string, string> = {
	sleeveless: "It's sleeveless.",
	upper_arm: "The sleeves end on your upper arm.",
	elbow: "The sleeves end at your elbow.",
	three_quarter: "The sleeves end between your elbow and your wrist.",
	wrist: "The sleeves end at your wrist bone.",
	past_wrist: "The sleeves go past your wrist, over part of your hand.",
};
const HEM: Record<string, string> = {
	above_waist: "The hem ends above your waist, so it's cropped.",
	waist: "The hem lands at your waist.",
	hip: "The hem lands at your hip.",
	upper_thigh: "The hem lands at your upper thigh.",
	above_knee: "The hem lands just above your knee.",
	knee: "The hem lands at your knee.",
	below_knee: "The hem lands just below your knee.",
	mid_calf: "The hem lands at mid-calf.",
	ankle: "The hem lands at your ankle.",
};
const DRAPE: Record<string, string> = {
	structured: "The fabric holds its shape.",
	soft: "The fabric falls softly.",
	flowing: "The fabric flows away from the body.",
};
const STRAIN: Record<string, string> = {
	some: "There's some creasing that may mean it's snug.",
	pulling: "I can see pulling, which usually means it's too tight there.",
};

const ASPECT_NAMES: Record<string, string> = {
	shoulderSeam: "shoulders",
	sleeveEnd: "sleeves",
	hem: "length",
	chest: "chest",
	waist: "waist",
	hips: "hips",
	drape: "drape",
	strain: "tightness",
	closeness: "body fit",
	colour: "colour",
	neckline: "neckline",
	length: "length",
	pattern: "pattern",
};

/** "a", "a and b", "a, b and c" */
export function list(items: string[]): string {
	if (items.length <= 1) return items[0] ?? "";
	return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

type Field = { value: string; confidence: "high" | "medium" | "low" };
const usable = (f: Field) => f.value !== "cant_tell" && f.confidence !== "low";

export function composeReport(
	obs: FitObservation,
	garmentTitle: string,
): FitReport {
	const differs = Object.entries(obs.fidelity)
		.filter(([, f]) => f.value === "differs" && f.confidence !== "low")
		.map(([k]) => ASPECT_NAMES[k] ?? k);

	if (!obs.garmentVisible) {
		return {
			trust: false,
			summary: `I can't see the ${garmentTitle} clearly in this picture, so I won't describe the fit. Please try again.`,
			sentences: [],
			cantTell: [],
			differs,
		};
	}
	if (differs.length > 0) {
		return {
			trust: false,
			summary: `Don't judge the fit from this one. The ${list([...new Set(differs)])} ${differs.length > 1 ? "don't" : "doesn't"} match the product photo, so this picture isn't a fair preview. Try again, or pick something else.`,
			sentences: [],
			cantTell: [],
			differs,
		};
	}

	const sentences: FitSentence[] = [];
	const cantTell: string[] = [];
	const add = (aspect: string, f: Field, text: string | undefined) => {
		if (!usable(f)) {
			if (f.value !== "no_shoulder_seam")
				cantTell.push(ASPECT_NAMES[aspect] ?? aspect);
			return;
		}
		if (text)
			sentences.push({
				aspect,
				text,
				confidence: f.confidence as "high" | "medium",
			});
	};

	add("shoulderSeam", obs.shoulderSeam, SHOULDER[obs.shoulderSeam.value]);
	add("sleeveEnd", obs.sleeveEnd, SLEEVE[obs.sleeveEnd.value]);
	add("hem", obs.hem, HEM[obs.hem.value]);

	// Group the three body areas by how close the garment sits.
	const areas = (["chest", "waist", "hips"] as const).filter((a) => {
		if (usable(obs[a])) return true;
		cantTell.push(a);
		return false;
	});
	const byFit = new Map<string, string[]>();
	for (const a of areas)
		byFit.set(obs[a].value, [...(byFit.get(obs[a].value) ?? []), a]);
	if (byFit.size > 0) {
		const parts = [...byFit].map(
			([fit, where]) => `${fit} at the ${list(where)}`,
		);
		const joined =
			parts.length > 1
				? `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`
				: parts[0];
		const lowest = areas.some((a) => obs[a].confidence === "medium")
			? "medium"
			: "high";
		sentences.push({
			aspect: "closeness",
			text: `It's ${joined}.`,
			confidence: lowest,
		});
	}

	add("drape", obs.drape, DRAPE[obs.drape.value]);
	if (obs.strain.value !== "none")
		add("strain", obs.strain, STRAIN[obs.strain.value]);

	const unsure = sentences
		.filter((s) => s.confidence === "medium")
		.map((s) => ASPECT_NAMES[s.aspect] ?? "fit");
	const summary = [
		...sentences.map((s) => s.text),
		cantTell.length
			? `I can't tell the ${list([...new Set(cantTell)])} from this picture.`
			: "",
		unsure.length
			? `I'm less sure about the ${list([...new Set(unsure)])}.`
			: "",
		"This is an AI preview, so the real fit may differ.",
	]
		.filter(Boolean)
		.join(" ");

	return {
		trust: true,
		summary,
		sentences,
		cantTell: [...new Set(cantTell)],
		differs,
	};
}

export type VisionConfig =
	| { mode: "mock" }
	| {
			mode: "live";
			apiKey: string;
			baseUrl: string;
			model: string;
			/** Used when the main model is out of quota or overloaded. */
			fallbackModel?: string;
			fetch?: typeof fetch;
	  };

const dataUrl = (bytes: Uint8Array, type: string) =>
	`data:${type};base64,${Buffer.from(bytes).toString("base64")}`;

/** Ask an OpenAI-compatible vision model to fill the observation schema. */
export async function observeFit(
	config: VisionConfig,
	input: {
		garmentTitle: string;
		product: { bytes: Uint8Array; type: string };
		result: { bytes: Uint8Array; type: string };
		/** Mock mode only: the catalog's fit notes, to make test reports sound plausible. */
		fitNotes?: string | null;
	},
): Promise<FitObservation> {
	if (config.mode === "mock")
		return mockObservation(input.garmentTitle, input.fitNotes ?? "");

	const request = (model: string) =>
		(config.fetch ?? fetch)(
			`${config.baseUrl.replace(/\/$/, "")}/chat/completions`,
			{
				method: "POST",
				headers: {
					"content-type": "application/json",
					authorization: `Bearer ${config.apiKey}`,
				},
				body: JSON.stringify({
					model,
					temperature: 0,
					response_format: {
						type: "json_schema",
						json_schema: {
							name: "fit_observation",
							strict: true,
							schema: z.toJSONSchema(FitObservation),
						},
					},
					messages: [
						{ role: "system", content: VISION_PROMPT },
						{
							role: "user",
							content: [
								{
									type: "text",
									text: `The garment is: ${input.garmentTitle}.`,
								},
								{ type: "text", text: "Image 1, the product photo:" },
								{
									type: "image_url",
									image_url: {
										url: dataUrl(input.product.bytes, input.product.type),
									},
								},
								{ type: "text", text: "Image 2, the AI try-on:" },
								{
									type: "image_url",
									image_url: {
										url: dataUrl(input.result.bytes, input.result.type),
									},
								},
							],
						},
					],
				}),
			},
		);
	const busy = (r: Response) => r.status === 429 || r.status === 503;
	let response = await request(config.model);
	// Hosted models shed load with 429/503; one retry after a short wait usually gets through.
	if (busy(response)) {
		await new Promise((r) => setTimeout(r, 2000));
		response = await request(config.model);
	}
	// Still busy or out of quota: a second model beats no report at all.
	if (busy(response) && config.fallbackModel)
		response = await request(config.fallbackModel);
	if (!response.ok)
		throw new Error(
			`Vision model returned ${response.status}: ${(await response.text()).slice(0, 300)}`,
		);
	const body = (await response.json()) as {
		choices?: { message?: { content?: string } }[];
	};
	const content = body.choices?.[0]?.message?.content ?? "";
	// Some providers wrap JSON in a code fence despite json_schema.
	const json = content.replace(/^```(?:json)?\s*|\s*```$/g, "");
	return FitObservation.parse(JSON.parse(json));
}

/**
 * Mock mode: no model call. Derives a plausible observation from the catalog's
 * fit notes so the app can be developed and demoed offline. Reports made this
 * way are flagged as test reports in the UI.
 */
function mockObservation(title: string, fitNotes: string): FitObservation {
	const text = `${title} ${fitNotes}`.toLowerCase();
	const pick = <T extends string>(pairs: [RegExp, T][], fallback: T): T =>
		pairs.find(([re]) => re.test(text))?.[1] ?? fallback;
	const sure = <T extends string>(value: T) => ({
		value,
		confidence: "high" as const,
	});
	const medium = <T extends string>(value: T) => ({
		value,
		confidence: "medium" as const,
	});
	const fitWord = pick<"close" | "relaxed" | "loose">(
		[
			[/close-fitting|tailored|close/, "close"],
			[/roomy|relaxed|oversized/, "loose"],
		],
		"relaxed",
	);
	return {
		garmentVisible: true,
		shoulderSeam: /sleeveless/.test(text)
			? sure("no_shoulder_seam")
			: sure("at_shoulder"),
		sleeveEnd: sure(
			pick(
				[
					[/sleeveless/, "sleeveless"],
					[/short (flutter )?sleeves|short-sleeve/, "upper_arm"],
				],
				"wrist",
			),
		),
		hem: sure(
			pick(
				[
					[/hem sits at the waist/, "waist"],
					[/mid-calf/, "mid_calf"],
					[/at the knee|the knee/, "knee"],
					[/at the hip|the hip/, "hip"],
				],
				"hip",
			),
		),
		chest: sure(fitWord),
		waist: medium(
			/ties at the waist|belt|tailored through the waist/.test(text)
				? "close"
				: fitWord,
		),
		hips: { value: "cant_tell", confidence: "low" },
		drape: sure(
			pick(
				[
					[/linen|viscose|drapey|flares/, "flowing"],
					[/wool|gabardine|denim|sturdy|firm/, "structured"],
				],
				"soft",
			),
		),
		strain: sure("none"),
		fidelity: {
			colour: sure(/\[mock:drift\]/.test(text) ? "differs" : "matches"),
			neckline: sure("matches"),
			length: sure("matches"),
			pattern: sure(
				/stripe|floral|print/.test(text) ? "matches" : "not_applicable",
			),
		},
	};
}

type GarmentInfo = {
	title: string;
	fabric: string | null;
	fitNotes: string | null;
	description: string | null;
	priceCents: number | null;
	currency: string | null;
};

const CLOSENESS_WORDS: Record<string, string> = {
	close: "close",
	relaxed: "relaxed, with a little room",
	loose: "loose",
};

/**
 * Answer a spoken or typed question from the stored observation and the shop's
 * own product data. Matching is by keyword, so an answer can only ever restate
 * what was observed or what the shop says, each attributed as such.
 */
export function answerQuestion(
	obs: FitObservation,
	garment: GarmentInfo,
	question: string,
): string {
	const q = question.toLowerCase();
	const report = composeReport(obs, garment.title);
	const has = (re: RegExp) => re.test(q);
	const cant = (what: string) => `I can't tell ${what} from this picture.`;

	if (has(/repeat|again|say that|whole report|summary|tell me everything/))
		return report.summary;
	if (has(/trust|accurate|real|reliable|match the (product|photo)/)) {
		return report.trust
			? "The try-on matches the product photo in colour, neckline, length and pattern, so it's a fair preview. It's still made by AI, so the real fit may differ."
			: report.summary;
	}
	if (!report.trust && !has(/price|cost|how much|fabric|material|feel/))
		return report.summary;

	if (has(/tuck/)) {
		const v = obs.hem.value;
		if (v === "cant_tell" || obs.hem.confidence === "low")
			return cant("the length well enough to say");
		return [
			"hip",
			"upper_thigh",
			"above_knee",
			"knee",
			"below_knee",
			"mid_calf",
			"ankle",
		].includes(v)
			? "Probably yes. The hem falls below your waist, so there's enough length to tuck in."
			: "Probably not. The hem is short, so there isn't much length to tuck in.";
	}

	const areas = (["chest", "waist", "hips"] as const).filter((a) =>
		has(
			a === "chest"
				? /chest|bust/
				: a === "waist"
					? /waist|tummy|stomach|belly/
					: /hip|bum|butt|seat/,
		),
	);
	const closenessAnswer = (asked: readonly ("chest" | "waist" | "hips")[]) => {
		const parts = asked.map((a) => {
			const f = obs[a];
			return usable(f)
				? `At the ${a}, it's ${CLOSENESS_WORDS[f.value]}.`
				: cant(`the ${a}`);
		});
		const strain =
			usable(obs.strain) && obs.strain.value !== "none"
				? STRAIN[obs.strain.value]
				: "";
		return [...parts, strain].filter(Boolean).join(" ");
	};
	if (areas.length || has(/tight|loose|snug|baggy/))
		return closenessAnswer(areas.length ? areas : ["chest", "waist", "hips"]);

	if (has(/sleeve|arm|wrist|elbow/)) {
		return usable(obs.sleeveEnd)
			? (SLEEVE[obs.sleeveEnd.value] ?? cant("the sleeves"))
			: cant("where the sleeves end");
	}
	if (has(/shoulder/)) {
		if (obs.shoulderSeam.value === "no_shoulder_seam")
			return "There are no shoulder seams to judge; it's sleeveless.";
		return usable(obs.shoulderSeam)
			? (SHOULDER[obs.shoulderSeam.value] ?? "")
			: cant("where the shoulder seams sit");
	}
	if (has(/long|short|length|hem|knee|ankle|calf|thigh|crop/)) {
		return usable(obs.hem)
			? (HEM[obs.hem.value] ?? "")
			: cant("where the hem lands");
	}
	if (has(/colou?r|shade/)) {
		const f = obs.fidelity.colour;
		const seen =
			f.value === "matches"
				? "The colour in the try-on matches the product photo."
				: f.value === "differs"
					? "The colour in the try-on doesn't match the product photo, so don't judge the colour from it."
					: cant("the colour well");
		return `The shop calls it ${garment.title}. ${seen}`;
	}
	if (
		has(
			/fabric|material|made (of|from)|feel|soft|warm|stretch|itch|cotton|wool|linen/,
		)
	) {
		return garment.fabric
			? `The shop says: ${garment.fabric}`
			: "The shop doesn't say what it's made of.";
	}
	if (has(/drape|flow|stiff|structured/)) {
		return usable(obs.drape)
			? (DRAPE[obs.drape.value] ?? "")
			: cant("how the fabric drapes");
	}
	if (has(/price|cost|how much/)) {
		if (garment.priceCents == null) return "The shop hasn't listed a price.";
		const price = new Intl.NumberFormat("en", {
			style: "currency",
			currency: garment.currency ?? "USD",
		}).format(garment.priceCents / 100);
		return `It costs ${price}.`;
	}
	if (has(/size|measure|chart/)) {
		return garment.fitNotes
			? `Nyx doesn't have a size chart for this one. Here's what the shop says about the fit: ${garment.fitNotes}`
			: "Nyx doesn't have a size chart or fit notes for this one.";
	}
	if (has(/what (is|does) it look|describe|style|look like|details/)) {
		return garment.description
			? `The shop describes it as: ${garment.description}`
			: report.summary;
	}
	if (has(/\bfit/)) return report.summary;
	return "I can answer about how it fits at the chest, waist or hips, the sleeves, the length, the shoulders, whether you can tuck it in, the colour, the fabric and the price. Try asking about one of those.";
}
