"use client";

import { Button } from "@nyx/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { errorInfo } from "@/lib/errors";
import { say } from "@/lib/speech";
import { orpc } from "@/utils/orpc";

import type { Garment } from "./catalog-step";

const MOCK_NOTE =
	"Test mode: this report comes from the shop's notes, not from looking at the picture.";

export function spokenReport(
	garment: Garment,
	report: { summary: string; source: string },
) {
	return `${report.source === "mock" ? `${MOCK_NOTE} ` : ""}Here's how the ${garment.title} fits. ${report.summary}`;
}

export function FitReport({
	tryOnId,
	garment,
}: {
	tryOnId: string;
	garment: Garment;
}) {
	const report = useQuery({
		...orpc.fitReport.queryOptions({ input: { tryOnId } }),
		retry: 1,
		staleTime: Number.POSITIVE_INFINITY,
	});
	const spokenFor = useRef<string | null>(null);

	useEffect(() => {
		if (report.data && spokenFor.current !== tryOnId) {
			spokenFor.current = tryOnId;
			say(spokenReport(garment, report.data), { interrupt: false });
		}
	}, [report.data, tryOnId, garment]);

	useEffect(() => {
		if (report.error)
			say(errorInfo(report.error).message, { interrupt: false });
	}, [report.error]);

	if (report.isLoading) {
		return (
			<p aria-busy="true" className="text-xl font-medium">
				Looking at how it fits…
			</p>
		);
	}
	if (report.error || !report.data) {
		return (
			<div className="grid gap-3">
				<p className="font-medium">{errorInfo(report.error).message}</p>
				<div>
					<Button
						className="h-12 px-6 text-base"
						onClick={() => report.refetch()}
					>
						Describe it again
					</Button>
				</div>
			</div>
		);
	}

	const r = report.data;
	return (
		<section aria-labelledby="fit-heading" className="grid gap-4">
			<h2 id="fit-heading" className="nyx-display text-[28px]">
				How it fits
			</h2>
			{r.source === "mock" && (
				<p className="bg-card rounded-xl p-4 text-base">{MOCK_NOTE}</p>
			)}

			{r.trust ? (
				<>
					<ul className="grid gap-2">
						{r.sentences.map((s) => (
							<li key={s.aspect} className="bg-card rounded-xl px-5 py-3.5">
								{s.text}
								{s.confidence === "medium" && (
									<span className="text-muted-foreground"> (less sure)</span>
								)}
							</li>
						))}
					</ul>
					{r.cantTell.length > 0 && (
						<p>Can't tell from this picture: {r.cantTell.join(", ")}.</p>
					)}
					<p className="text-base">
						This is an AI preview, so the real fit may differ.
					</p>
				</>
			) : (
				<div className="border-destructive grid gap-2 rounded-xl border-2 p-5">
					<p className="text-xl font-semibold">Don't trust this picture</p>
					<p>{r.summary}</p>
				</div>
			)}

			<div>
				<Button
					variant="outline"
					className="h-12 px-6 text-base"
					onClick={() => say(spokenReport(garment, r))}
				>
					Read it again
				</Button>
			</div>
		</section>
	);
}
