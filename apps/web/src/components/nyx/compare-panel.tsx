"use client";

import { Button } from "@nyx/ui/components/button";
import { useState } from "react";

import { errorInfo } from "@/lib/errors";
import { say } from "@/lib/speech";
import { client } from "@/utils/orpc";

import type { Garment } from "./catalog-step";

export type Tried = { garment: Garment; tryOnId: string };

/** Read two saved reports back to back. Uses stored reports only: no new try-ons. */
export function ComparePanel({
	current,
	others,
}: {
	current: Tried;
	others: Tried[];
}) {
	const [result, setResult] = useState<
		{ title: string; summary: string }[] | null
	>(null);
	const [busy, setBusy] = useState(false);

	if (others.length === 0) return null;

	async function compare(other: Tried) {
		setBusy(true);
		try {
			const [a, b] = await Promise.all([
				client.fitReport({ tryOnId: current.tryOnId }),
				client.fitReport({ tryOnId: other.tryOnId }),
			]);
			const pair = [
				{ title: current.garment.title, summary: a.summary },
				{ title: other.garment.title, summary: b.summary },
			];
			setResult(pair);
			say(
				`First, the ${pair[0]?.title}. ${pair[0]?.summary} Next, the ${pair[1]?.title}. ${pair[1]?.summary}`,
			);
		} catch (e) {
			say(errorInfo(e).message);
		} finally {
			setBusy(false);
		}
	}

	return (
		<section
			aria-labelledby="compare-heading"
			className="grid gap-4 border-t pt-6"
		>
			<h2 id="compare-heading" className="nyx-display text-[28px]">
				Compare with something you tried
			</h2>
			<ul className="flex flex-wrap gap-2">
				{others.map((o) => (
					<li key={o.tryOnId}>
						<Button
							variant="outline"
							className="h-11 px-4 text-base"
							disabled={busy}
							onClick={() => compare(o)}
						>
							Compare with the {o.garment.title}
						</Button>
					</li>
				))}
			</ul>
			{result && (
				<div className="grid gap-4 sm:grid-cols-2">
					{result.map((r) => (
						<div key={r.title} className="bg-card rounded-xl p-5">
							<h3 className="mb-2 text-xl font-semibold">{r.title}</h3>
							<p>{r.summary}</p>
						</div>
					))}
				</div>
			)}
		</section>
	);
}
