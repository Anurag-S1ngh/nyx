"use client";
import Link from "next/link";
import { ModeToggle } from "./mode-toggle";
import { Mark } from "./nyx/art";
import { VoiceToggle } from "./nyx/voice-toggle";

export default function Header() {
	const link =
		"hover:bg-secondary rounded-md px-2.5 py-2 text-[15px] font-medium transition-colors";
	return (
		<header className="bg-background sticky top-0 z-40">
			<div className="mx-auto max-w-[1072px] px-6">
				<div className="flex min-h-[72px] flex-wrap items-center gap-x-8 gap-y-1 border-b py-3 sm:min-h-24">
					{/* Plain links: a full load always leads back to the start of the page. */}
					<a
						href="/"
						className="nyx-display flex items-center gap-1.5 text-[22px]"
					>
						<Mark className="size-5" />
						Nyx
					</a>
					<nav
						aria-label="Main"
						className="-ml-2.5 hidden items-center gap-1 sm:flex"
					>
						<a href="/#how" className={link}>
							How it works
						</a>
						<Link href="/privacy" className={link}>
							Privacy
						</Link>
					</nav>
					<div className="ml-auto flex items-center gap-3">
						<ModeToggle />
						<VoiceToggle />
					</div>
				</div>
			</div>
		</header>
	);
}
