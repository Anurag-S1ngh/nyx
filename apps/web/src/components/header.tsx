"use client";
import Link from "next/link";
import { ModeToggle } from "./mode-toggle";
import { VoiceToggle } from "./nyx/voice-toggle";

export default function Header() {
	return (
		<header className="border-b">
			<div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
				<Link href="/" className="text-2xl font-semibold tracking-tight">
					Nyx
				</Link>
				<nav aria-label="Main" className="flex flex-wrap items-center gap-2">
					<Link
						href="/privacy"
						className="px-2 py-2 text-base underline underline-offset-4"
					>
						Privacy
					</Link>
					<VoiceToggle />
					<ModeToggle />
				</nav>
			</div>
		</header>
	);
}
