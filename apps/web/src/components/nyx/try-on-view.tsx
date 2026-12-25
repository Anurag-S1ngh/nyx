"use client";

import { Button } from "@nyx/ui/components/button";
import { useEffect, useRef, useState } from "react";

import { errorInfo } from "@/lib/errors";
import { say } from "@/lib/speech";
import { client } from "@/utils/orpc";

import { type Garment, price } from "./catalog-step";

export type TryOn = Awaited<ReturnType<typeof client.getTryOn>>;

type Props = {
	personPhotoId: string;
	garment: Garment;
	onBack: () => void;
	onNewPhoto: () => void;
	onDone: (tryOn: TryOn) => void;
	children?: (tryOn: TryOn) => React.ReactNode;
};

const POLL_MS = 2500;
const SLOW_MS = 60_000;
const GIVE_UP_MS = 180_000;

export function TryOnView({
	personPhotoId,
	garment,
	onBack,
	onNewPhoto,
	onDone,
	children,
}: Props) {
	const [tryOn, setTryOn] = useState<TryOn | null>(null);
	const [error, setError] = useState<{ code: string; message: string } | null>(
		null,
	);
	const [attempt, setAttempt] = useState(0);
	const [slow, setSlow] = useState(false);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const onDoneRef = useRef(onDone);
	onDoneRef.current = onDone;

	useEffect(() => {
		headingRef.current?.focus();
	}, []);

	// Start (or reuse) the try-on, then poll until it settles.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the effect on "Try again"
	useEffect(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		setError(null);
		setTryOn(null);
		setSlow(false);
		const startedAt = Date.now();
		let saidSlow = false;

		const fail = (e: unknown) => {
			if (stopped) return;
			const info = errorInfo(e);
			if (info.code === "RATE_LIMITED") {
				say(info.message);
				timer = setTimeout(start, (info.retryAfter ?? 5) * 1000);
				return;
			}
			setError(info);
			say(info.message);
		};

		const poll = async (id: string) => {
			try {
				const row = await client.getTryOn({ id });
				if (stopped) return;
				setTryOn(row);
				if (row.status !== "pending") return settle(row);
				const waited = Date.now() - startedAt;
				if (waited > GIVE_UP_MS) {
					// It may still finish: "Try again" picks the same try-on back up, never a new charge.
					const message =
						"This is taking much longer than usual, so I've stopped waiting. Press Try again to check on it.";
					setError({ code: "TIMEOUT", message });
					say(message);
					return;
				}
				if (waited > SLOW_MS && !saidSlow) {
					saidSlow = true;
					setSlow(true);
					say("This is taking longer than usual. Still working on it.");
				}
				timer = setTimeout(() => poll(id), POLL_MS);
			} catch (e) {
				fail(e);
			}
		};

		const settle = (row: TryOn) => {
			if (row.status === "success") onDoneRef.current(row);
			else {
				const message =
					row.message ??
					"That try-on didn't finish. You weren't charged. Please try again.";
				setError({ code: row.errorCode ?? "FAILED", message });
				say(message);
			}
		};

		async function start() {
			try {
				const row = await client.startTryOn({
					personPhotoId,
					garmentId: garment.id,
				});
				if (stopped) return;
				setTryOn(row);
				if (row.status === "pending") {
					// Fill the wait with something useful: the garment itself.
					say(
						`Trying on the ${garment.title}. It takes about half a minute. While you wait: ${[garment.description, garment.fabric, garment.fitNotes, price(garment) && `It costs ${price(garment)}.`].filter(Boolean).join(" ")}`,
					);
					timer = setTimeout(() => poll(row.id), POLL_MS);
				} else settle(row);
			} catch (e) {
				fail(e);
			}
		}

		start();
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	}, [personPhotoId, garment, attempt]);

	const done = tryOn?.status === "success" && tryOn.resultUrl;

	return (
		<section aria-labelledby="tryon-heading" className="grid gap-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h1
					id="tryon-heading"
					ref={headingRef}
					tabIndex={-1}
					className="nyx-display text-4xl outline-none sm:text-[44px]"
				>
					{garment.title}
				</h1>
				<Button
					variant="outline"
					className="h-11 px-4 text-base"
					onClick={onBack}
				>
					Back to the catalog
				</Button>
			</div>

			{!done && !error && (
				<div className="grid gap-2" aria-busy="true">
					<p className="text-xl font-medium">
						Making your try-on. This takes about half a minute.
					</p>
					<p className="text-base">
						{slow
							? "It's taking longer than usual. Still working on it."
							: "You can keep using the page while you wait."}
					</p>
				</div>
			)}

			{error && (
				<div className="grid gap-4">
					<p className="text-destructive text-xl font-medium">
						{error.message}
					</p>
					<div className="flex flex-wrap gap-3">
						{[
							"PERSON_PHOTO_REJECTED",
							"IMAGE_REJECTED",
							"CONSENT_REVOKED",
						].includes(error.code) ? (
							<Button className="h-12 px-6 text-base" onClick={onNewPhoto}>
								Take a new photo
							</Button>
						) : [
								"GARMENT_REJECTED",
								"CREDIT_FLOOR",
								"INSUFFICIENT_CREDITS",
								"PER_PERSON_LIMIT",
							].includes(error.code) ? null : (
							<Button
								className="h-12 px-6 text-base"
								onClick={() => setAttempt((a) => a + 1)}
							>
								Try again
							</Button>
						)}
						<Button
							variant="outline"
							className="h-12 px-6 text-base"
							onClick={onBack}
						>
							Pick something else
						</Button>
					</div>
				</div>
			)}

			{done && (
				<div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
					<figure className="bg-card grid gap-3 rounded-xl p-6 lg:sticky lg:top-28">
						{/* biome-ignore lint/performance/noImgElement: served byte-for-byte so the embedded AI label survives */}
						<img
							src={tryOn.resultUrl ?? undefined}
							alt={`AI-generated preview of you wearing the ${garment.title}. The fit report describes it.`}
							className="mx-auto max-h-[70vh] rounded-xl"
						/>
						<figcaption className="text-muted-foreground text-center text-[15px]">
							AI-generated try-on. The real fit may differ.
						</figcaption>
					</figure>
					<div className="grid gap-8">{children?.(tryOn)}</div>
				</div>
			)}
		</section>
	);
}
