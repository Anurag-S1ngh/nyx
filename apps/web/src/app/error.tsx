"use client";

import { Button } from "@nyx/ui/components/button";
import { useEffect } from "react";

import { say } from "@/lib/speech";

export default function ErrorPage({
	error,
	reset,
}: {
	error: Error & { digest?: string };
	reset: () => void;
}) {
	useEffect(() => {
		console.error(error);
		say("Something went wrong on our side. Press Try again.");
	}, [error]);

	return (
		<section className="grid gap-4">
			<h1 className="nyx-display text-4xl sm:text-[44px]">
				Something went wrong
			</h1>
			<p>Something went wrong on our side. Your photo and try-ons are safe.</p>
			<div>
				<Button className="h-12 px-6 text-base" onClick={reset}>
					Try again
				</Button>
			</div>
		</section>
	);
}
