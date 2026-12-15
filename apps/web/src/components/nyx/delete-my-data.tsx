"use client";

import { Button } from "@nyx/ui/components/button";
import { useState } from "react";

import { errorInfo } from "@/lib/errors";
import { say } from "@/lib/speech";
import { client } from "@/utils/orpc";

export function DeleteMyData() {
	const [state, setState] = useState<
		"idle" | "confirm" | "busy" | "done" | "nothing"
	>("idle");

	async function remove() {
		const session = JSON.parse(
			sessionStorage.getItem("nyx-session") ?? "{}",
		) as {
			consentId?: string;
			personPhotoId?: string;
		};
		if (!session.consentId && !session.personPhotoId) {
			setState("nothing");
			say("There's no photo from this session to delete.");
			return;
		}
		setState("busy");
		try {
			await client.deleteMyData({
				personPhotoId: session.personPhotoId,
				consentId: session.consentId,
			});
			sessionStorage.removeItem("nyx-session");
			setState("done");
			say(
				"Done. Your photo and your try-ons are deleted, and your agreement is withdrawn.",
			);
		} catch (e) {
			setState("idle");
			say(errorInfo(e).message);
		}
	}

	if (state === "done")
		return <p className="font-medium">Deleted. Your agreement is withdrawn.</p>;
	if (state === "nothing")
		return (
			<p className="font-medium">
				There's no photo from this session to delete.
			</p>
		);
	if (state === "confirm" || state === "busy") {
		return (
			<div className="flex flex-wrap items-center gap-3">
				<p className="w-full font-medium">
					Delete your photo and all its try-ons? This can't be undone.
				</p>
				<Button
					className="h-12 bg-red-700 px-6 text-base text-white hover:bg-red-800"
					disabled={state === "busy"}
					onClick={remove}
				>
					Yes, delete everything
				</Button>
				<Button
					variant="outline"
					className="h-12 px-6 text-base"
					onClick={() => setState("idle")}
				>
					Cancel
				</Button>
			</div>
		);
	}
	return (
		<div>
			<Button
				className="h-12 bg-red-700 px-6 text-base text-white hover:bg-red-800"
				onClick={() => setState("confirm")}
			>
				Delete my photo and try-ons
			</Button>
		</div>
	);
}
