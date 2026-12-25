"use client";

import { Button } from "@nyx/ui/components/button";
import {
	ArrowRight,
	Check,
	CircleCheck,
	Ear,
	MessageCircle,
	Mic,
	MoveHorizontal,
	Play,
	Ruler,
	Shirt,
	Trash2,
	TriangleAlert,
	Volume2,
} from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

import { ArtLeft, ArtLine, ArtRight } from "./art";

/** Breaks out of the page column to the full window width. */
const BLEED = "mx-[calc(50%-50vw)]";

const CHECKS = [
	{
		icon: Shirt,
		color: "bg-[#0a84ff]",
		title: "Shoulders",
		text: "Whether the seams sit on your shoulders or past them.",
	},
	{
		icon: MoveHorizontal,
		color: "bg-[#74748a]",
		title: "Sleeves",
		text: "Where they end: upper arm, wrist or beyond.",
	},
	{
		icon: Ruler,
		color: "bg-[#23924f]",
		title: "Hem",
		text: "Where it lands on your hips, knees or legs.",
	},
	{
		icon: Ear,
		color: "bg-[#d63384]",
		title: "Closeness",
		text: "Close or loose at the chest, waist and hips.",
	},
];

function Card({
	title,
	text,
	className = "",
	children,
}: {
	title: string;
	text: string;
	className?: string;
	children: ReactNode;
}) {
	return (
		<li
			className={`bg-card flex flex-col overflow-hidden rounded-xl ${className}`}
		>
			<div
				aria-hidden="true"
				className="flex min-h-40 flex-1 flex-col justify-center"
			>
				{children}
			</div>
			<div className="px-6 pt-2 pb-5">
				<h3 className="text-[17px] font-semibold tracking-tight">{title}</h3>
				<p className="text-muted-foreground mt-1 text-[15px] leading-[22px]">
					{text}
				</p>
			</div>
		</li>
	);
}

/** A drawing of a phone. Everything inside is a picture, so it is hidden from screen readers. */
function Phone({ children }: { children: ReactNode }) {
	return (
		<div
			aria-hidden="true"
			className="bg-card flex h-[340px] justify-center overflow-hidden rounded-xl pt-7"
		>
			<div className="h-[520px] w-[240px] shrink-0 overflow-hidden rounded-[40px] border-[7px] border-[#171717] bg-white text-[#171717] shadow-[0_0_0_1.5px_#6b6967]">
				<div className="relative flex h-9 items-center justify-between px-5 text-[11px] font-semibold">
					<span>9:41</span>
					<span className="absolute top-2 left-1/2 h-5 w-[68px] -translate-x-1/2 rounded-full bg-black" />
					<Volume2 className="size-3.5" />
				</div>
				{children}
			</div>
		</div>
	);
}

function Split({
	tone,
	eyebrow,
	title,
	text,
	points,
	flip,
	children,
}: {
	tone: string;
	eyebrow: string;
	title: string;
	text: string;
	points: string[];
	flip?: boolean;
	children: ReactNode;
}) {
	return (
		<section className="grid items-center gap-12 border-t py-20 lg:grid-cols-2 lg:gap-24 lg:py-24">
			<div className={flip ? "lg:order-2" : ""}>
				<p className={`text-sm font-semibold ${tone}`}>{eyebrow}</p>
				<h2 className="nyx-display mt-4 text-4xl sm:text-[44px]">{title}</h2>
				<p className="text-body mt-4 text-[19px] leading-[27px] tracking-[-0.3px]">
					{text}
				</p>
				<ul className={`mt-6 grid gap-4 text-[17px] font-medium ${tone}`}>
					{points.map((p) => (
						<li key={p} className="flex items-center gap-4">
							<Check
								aria-hidden
								className="size-5 shrink-0"
								strokeWidth={2.5}
							/>
							{p}
						</li>
					))}
				</ul>
			</div>
			<div className={flip ? "lg:order-1" : ""}>{children}</div>
		</section>
	);
}

export function Welcome({
	onStart,
	onSample,
}: {
	onStart: () => void;
	onSample: () => void;
}) {
	const startRef = useRef<HTMLButtonElement>(null);

	// Start is one key press away, unless the visitor followed a link further down.
	useEffect(() => {
		if (!window.location.hash) startRef.current?.focus({ preventScroll: true });
	}, []);

	return (
		<div className="-my-10">
			<section
				aria-labelledby="welcome-heading"
				className={`${BLEED} nyx-hero relative overflow-hidden`}
			>
				<ArtLeft className="absolute top-6 left-[calc(50%-740px)] hidden w-[440px] xl:block" />
				<ArtRight className="absolute top-6 right-[calc(50%-740px)] hidden w-[440px] xl:block" />
				<div className="relative mx-auto flex max-w-[580px] flex-col items-center px-6 pt-16 text-center xl:min-h-[540px] xl:justify-center xl:pt-0">
					<h1
						id="welcome-heading"
						className="nyx-display text-[44px] leading-[1.1] sm:text-[68px]"
					>
						The fitting room you can hear.
					</h1>
					<p className="text-body mt-4 max-w-[430px] text-[17px] leading-[26px] font-medium tracking-[-0.22px]">
						Nyx tries clothes on a photo of you, then tells you out loud how
						they fit, and when not to trust the picture.
					</p>
					<div className="mt-6 flex flex-wrap justify-center gap-4">
						<Button
							ref={startRef}
							className="h-12 gap-2.5 px-6 text-[17px]"
							onClick={onStart}
						>
							<Volume2 aria-hidden className="size-5" />
							Start
						</Button>
						<Button
							variant="secondary"
							className="h-12 gap-2.5 px-6 text-[17px]"
							onClick={onSample}
						>
							<Play aria-hidden className="size-4.5 fill-current" />
							Try with a sample model
						</Button>
					</div>
					<p className="text-muted-foreground mt-5 max-w-[430px] text-[15px] leading-[22px]">
						Nyx talks. If you use a screen reader, turn{" "}
						<strong className="text-foreground font-semibold">Nyx voice</strong>{" "}
						off at the top of the page, and your screen reader will read
						everything instead.
					</p>
				</div>
				<div className="mx-auto mt-8 flex max-w-2xl px-4 xl:hidden">
					<ArtLeft className="w-1/2" />
					<ArtRight className="w-1/2" />
				</div>
			</section>

			<section
				id="how"
				aria-labelledby="how-heading"
				className="scroll-mt-24 py-20"
			>
				<h2
					id="how-heading"
					className="nyx-display text-center text-4xl sm:text-[44px]"
				>
					Try clothes on in a whole new way.
				</h2>
				<ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
					<Card
						title="Spoken"
						text="A clear description of the fit, read out loud."
						className="lg:row-span-2"
					>
						<div className="mt-6 ml-6 grid gap-1 overflow-hidden rounded-l-[26px] bg-black p-1 pr-0 shadow-xl">
							{CHECKS.map((c, i) => (
								<div
									key={c.title}
									className={`flex gap-4 rounded-l-[22px] p-4 ${i === 1 ? "bg-[#2b2b2b]" : "bg-[#141414]"}`}
								>
									<span
										className={`grid size-9 shrink-0 place-items-center rounded-full text-white ${c.color}`}
									>
										<c.icon className="size-5" />
									</span>
									<span className="text-[15px] leading-5 text-[#b3b1ae]">
										<span className="block pb-0.5 text-[17px] font-semibold text-white">
											{c.title}
										</span>
										{c.text}
									</span>
								</div>
							))}
						</div>
					</Card>
					<Card
						title="Honest"
						text="Every picture is checked against the product photo."
					>
						<span className="mx-auto rounded-full border-[3px] border-[#a5dfbf] p-1.5">
							<span className="flex items-center gap-2 rounded-full bg-[#45c77f] px-4 py-2 text-lg font-semibold text-[#0d2b1a]">
								<CircleCheck className="size-6" />
								Matches
							</span>
						</span>
					</Card>
					<Card
						title="Guided"
						text="Nyx talks you into frame, then takes the photo for you."
					>
						<div className="bg-background mt-6 ml-6 rounded-l-2xl border border-r-0 px-4 py-1 text-[15px] font-medium">
							{["Step back a little", "Face the camera", "Got it"].map((t) => (
								<div
									key={t}
									className="text-tone-blue flex items-center gap-3 border-b py-2.5 last:border-0"
								>
									<CircleCheck className="size-4.5" />
									{t}
								</div>
							))}
						</div>
					</Card>
					<Card
						title="Private"
						text="Nothing happens until you agree. Delete your photo any time."
					>
						<div className="bg-background mx-6 mt-6 flex items-center justify-between rounded-2xl border p-5">
							<span>
								<span className="block text-xl font-semibold">Your photo</span>
								<span className="text-muted-foreground text-[15px]">
									Delete everything
								</span>
							</span>
							<span className="bg-secondary grid size-11 place-items-center rounded-full">
								<Trash2 className="text-tone-orange size-5" />
							</span>
						</div>
					</Card>
					<Card
						title="Curious"
						text="Ask anything about the fit, by voice or by typing."
					>
						<div className="mt-4 flex items-center justify-center gap-3 text-white">
							<span className="grid size-[72px] place-items-center rounded-full bg-[#34c759]">
								<Ruler className="size-8" />
							</span>
							<span className="grid size-[90px] place-items-center rounded-full bg-[#0a84ff]">
								<Mic className="size-11" />
							</span>
							<span className="grid size-[72px] place-items-center rounded-full bg-[#ff5413]">
								<MessageCircle className="size-8" />
							</span>
						</div>
					</Card>
				</ul>
			</section>

			<section
				aria-labelledby="steps-heading"
				className="border-t py-20 lg:py-24"
			>
				<h2 id="steps-heading" className="nyx-display text-4xl sm:text-[44px]">
					Pick it, wear it, hear it.
					<br />
					All in one place.
				</h2>
				<ol className="mt-12 grid gap-8 md:grid-cols-3">
					<li>
						<Phone>
							<p className="px-4 pt-3 pb-2 text-[15px] font-semibold">
								Choose something
							</p>
							{[
								["navy-wool-blazer", "Navy wool blazer", "$129.00"],
								["red-floral-wrap-dress", "Red floral wrap dress", "$99.00"],
								["camel-trench-coat", "Camel trench coat", "$189.00"],
							].map(([id, title, cost]) => (
								<div
									key={id}
									className="mx-3 mb-2 flex items-center gap-3 rounded-2xl bg-[#f6f4ef] p-2.5"
								>
									{/* biome-ignore lint/performance/noImgElement: small static catalog images */}
									<img
										src={`/garments/small/${id}.webp`}
										alt=""
										loading="lazy"
										className="size-14 rounded-xl bg-white object-contain"
									/>
									<span className="text-xs leading-4 font-semibold">
										{title}
										<span className="block font-normal text-[#5f5d5b]">
											{cost}
										</span>
									</span>
								</div>
							))}
						</Phone>
						<h3 className="text-tone-blue mt-5 text-center text-base font-medium">
							Pick from the catalog
						</h3>
						<p className="text-muted-foreground mt-1 text-center text-[15px]">
							Numbered, and read out loud.
						</p>
					</li>
					<li>
						<Phone>
							{/* biome-ignore lint/performance/noImgElement: one static picture */}
							<img
								src="/home/try-on.webp"
								alt=""
								loading="lazy"
								className="h-[228px] w-full object-cover object-top"
							/>
							<p className="py-2 text-center text-[11px] text-[#5f5d5b]">
								AI-generated try-on
							</p>
						</Phone>
						<h3 className="text-tone-green mt-5 text-center text-base font-medium">
							See it on you
						</h3>
						<p className="text-muted-foreground mt-1 text-center text-[15px]">
							Made with the Clothsy AI try-on API.
						</p>
					</li>
					<li>
						<Phone>
							<p className="px-4 pt-3 pb-3 text-[15px] font-semibold">
								How it fits
							</p>
							<div className="grid gap-2 px-3 text-[13px] leading-[18px]">
								{[
									"The shoulder seams sit on your shoulders.",
									"The sleeves end at your wrist bone.",
									"The hem lands at your hip.",
									"It's relaxed at the chest, waist and hips.",
								].map((t) => (
									<p key={t} className="rounded-2xl bg-[#f6f4ef] px-3.5 py-2.5">
										{t}
									</p>
								))}
							</div>
						</Phone>
						<h3 className="text-tone-orange mt-5 text-center text-base font-medium">
							Hear how it fits
						</h3>
						<p className="text-muted-foreground mt-1 text-center text-[15px]">
							Then ask whatever you like.
						</p>
					</li>
				</ol>
			</section>

			<section
				aria-label="More about Nyx"
				className={`${BLEED} bg-card py-20 lg:py-24`}
			>
				<div className="mx-auto grid max-w-[1072px] gap-x-20 gap-y-14 px-6 md:grid-cols-2">
					{[
						[
							"Use it your way",
							"Everything works by keyboard, by screen reader or by voice. One switch stops Nyx from talking over your screen reader.",
						],
						[
							"You agree first",
							"Nyx reads the agreement to you before it takes a photo. You can agree by typing, or by saying it where your browser supports speech.",
						],
						[
							"No silent waiting",
							"A new try-on takes about half a minute. While it's being made, Nyx tells you about the fabric, the cut and the price.",
						],
						[
							"Clearly labelled",
							"Every try-on is an AI-made preview. Nyx says so on screen and out loud, and reminds you the real fit may differ.",
						],
					].map(([title, text]) => (
						<div key={title}>
							<h2 className="text-tone-blue text-sm font-semibold">{title}</h2>
							<p className="text-body mt-2 text-[17px] leading-[26px] tracking-[-0.22px]">
								{text}
							</p>
						</div>
					))}
				</div>
			</section>

			<div className="-mt-px">
				<Split
					flip
					tone="text-tone-amber"
					eyebrow="Hands-free"
					title="A good photo, without seeing the screen."
					text="Prop up your phone or laptop and step back. Nyx watches the framing and tells you the one thing to fix."
					points={[
						"One instruction at a time",
						"Takes the photo by itself",
						"Or use a photo you have",
					]}
				>
					<Phone>
						<div className="relative mx-2 mt-1 h-[280px] overflow-hidden rounded-3xl bg-[#2b2a29]">
							<div className="absolute inset-x-12 top-8 bottom-0 rounded-t-[60px] border-[3px] border-b-0 border-dashed border-[#ffcf7a]" />
							<div className="absolute top-16 left-1/2 size-14 -translate-x-1/2 rounded-full bg-[#ffcf7a]" />
							<div className="absolute top-[126px] left-1/2 h-40 w-24 -translate-x-1/2 rounded-t-[34px] bg-[#7cc4ff]" />
							<p className="absolute inset-x-3 bottom-3 rounded-2xl bg-white px-3 py-2.5 text-center text-[13px] leading-[18px] font-semibold">
								Step back. Your feet are cut off.
							</p>
						</div>
					</Phone>
				</Split>
				<Split
					tone="text-tone-green"
					eyebrow="Honest"
					title="It tells you when the picture is wrong."
					text="AI pictures can change a colour or shorten a dress. Nyx compares each one with the real product before it describes the fit."
					points={[
						"Colour and pattern",
						"Neckline and length",
						"Says so when it can't tell",
					]}
				>
					<Phone>
						<div className="mx-3 mt-6 rounded-3xl bg-[#fff1ea] p-5">
							<TriangleAlert className="size-8 text-[#c23b06]" />
							<p className="mt-3 text-lg leading-6 font-semibold">
								Don't trust this picture
							</p>
							<p className="mt-2 text-[13px] leading-[19px] text-[#474645]">
								The colour doesn't match the product. Don't judge the fit from
								this one.
							</p>
						</div>
						<p className="mt-4 text-center text-[11px] text-[#5f5d5b]">
							Example
						</p>
					</Phone>
				</Split>
			</div>

			<section aria-labelledby="go-heading" className={`${BLEED} bg-card`}>
				<div className="mx-auto grid max-w-[1072px] items-center gap-10 px-6 py-20 lg:grid-cols-2">
					<div>
						<h2 id="go-heading" className="nyx-display text-4xl sm:text-[44px]">
							Step into Nyx
						</h2>
						<p className="text-body mt-4 max-w-[400px] text-[17px] leading-[26px] tracking-[-0.22px]">
							Made for blind and low-vision shoppers, and for anyone who would
							rather hear it.
						</p>
						<Button
							variant="link"
							className="text-tone-blue mt-4 h-11 gap-2 px-0 text-[17px]"
							onClick={onStart}
						>
							Go to the fitting room
							<ArrowRight aria-hidden className="size-5" />
						</Button>
					</div>
					<ArtLine className="w-full" />
				</div>
			</section>
		</div>
	);
}
