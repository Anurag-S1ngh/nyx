"use client";

import { Button } from "@nyx/ui/components/button";
import { useEffect, useRef } from "react";

import { say } from "@/lib/speech";
import type { client } from "@/utils/orpc";

export type Garment = Awaited<ReturnType<typeof client.garments>>[number];

export const price = (g: Garment) =>
	g.priceCents == null
		? ""
		: new Intl.NumberFormat("en", {
				style: "currency",
				currency: g.currency ?? "USD",
			}).format(g.priceCents / 100);

type Props = {
	garments: Garment[] | undefined;
	loading: boolean;
	onTry: (garment: Garment) => void;
	onNewPhoto: () => void;
	triedIds: Set<string>;
	/** New try-ons are paused (credit floor reached). Cached ones still work. */
	paused: boolean;
};

const PAUSED =
	"New try-ons are paused right now. You can still open the ones already made, including everything on the sample model.";

export function CatalogStep({
	garments,
	loading,
	onTry,
	onNewPhoto,
	triedIds,
	paused,
}: Props) {
	const headingRef = useRef<HTMLHeadingElement>(null);
	const spoken = useRef(false);

	useEffect(() => {
		headingRef.current?.focus();
	}, []);

	useEffect(() => {
		if (!garments || spoken.current) return;
		spoken.current = true;
		const names = garments.map((g, i) => `${i + 1}, ${g.title}`).join(". ");
		say(
			`${paused ? `${PAUSED} ` : ""}There are ${garments.length} things to try on. ${names}. Press Tab to move through them. Each one has a Try on button.`,
		);
	}, [garments, paused]);

	return (
		<section aria-labelledby="catalog-heading" className="grid gap-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h1
					id="catalog-heading"
					ref={headingRef}
					tabIndex={-1}
					className="nyx-display text-4xl outline-none sm:text-[44px]"
				>
					Choose something to try on
				</h1>
				<Button
					variant="outline"
					className="h-11 px-4 text-base"
					onClick={onNewPhoto}
				>
					Use a different photo
				</Button>
			</div>

			{paused && <p className="bg-card rounded-xl p-5">{PAUSED}</p>}
			{loading && <p>Loading the catalog…</p>}
			{garments?.length === 0 && (
				<p>Nothing is available to try on right now.</p>
			)}

			<ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
				{garments?.map((g, i) => (
					<li key={g.id}>
						<article
							aria-labelledby={`g-${g.id}`}
							className="bg-card flex h-full flex-col gap-3 rounded-xl p-6"
						>
							{/* biome-ignore lint/performance/noImgElement: small static catalog images */}
							<img
								src={g.imageUrl.replace(
									/^\/garments\/(.+)\.jpg$/,
									"/garments/small/$1.webp",
								)}
								onError={(e) => {
									// No small copy of this one: show the full photo.
									if (e.currentTarget.getAttribute("src") !== g.imageUrl)
										e.currentTarget.src = g.imageUrl;
								}}
								alt=""
								className="mb-2 h-60 w-full rounded-xl bg-white object-contain p-4"
								loading="lazy"
							/>
							<h2
								id={`g-${g.id}`}
								className="text-[17px] font-semibold tracking-tight"
							>
								<span className="sr-only">{i + 1}. </span>
								{g.title}
							</h2>
							<p className="text-[15px] leading-[22px]">
								{price(g)}
								{g.fabric && <> · {g.fabric}</>}
							</p>
							{g.fitNotes && (
								<p className="text-muted-foreground pb-2 text-[15px] leading-[22px]">
									{g.fitNotes}
								</p>
							)}
							<Button
								className="mt-auto h-12 px-6 text-base"
								onClick={() => onTry(g)}
							>
								{triedIds.has(g.id) ? "See your try-on" : "Try on"}
								<span className="sr-only"> the {g.title}</span>
							</Button>
						</article>
					</li>
				))}
			</ol>
		</section>
	);
}
