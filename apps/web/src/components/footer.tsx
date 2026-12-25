import Link from "next/link";
import { Mark } from "./nyx/art";

const REPO = "https://github.com/Anurag-S1ngh/nyx";

export default function Footer() {
	const link =
		"text-muted-foreground hover:text-foreground inline-block py-1 transition-colors";
	return (
		<footer className="mx-auto flex w-full max-w-[1072px] flex-wrap gap-x-20 gap-y-8 px-6 py-16 text-sm">
			<Mark className="text-muted-foreground mt-1 size-5" />
			<div>
				<p className="pb-1 font-semibold">Nyx</p>
				<ul>
					<li>
						<a href="/#how" className={link}>
							How it works
						</a>
					</li>
					<li>
						<Link href="/privacy" className={link}>
							Privacy
						</Link>
					</li>
				</ul>
			</div>
			<div>
				<p className="pb-1 font-semibold">Project</p>
				<ul>
					<li>
						<a href={REPO} className={link}>
							Source code on GitHub
						</a>
					</li>
					<li>
						<a
							href="https://clothsyai.fabricvton.com/docs/api"
							className={link}
						>
							Clothsy AI try-on API
						</a>
					</li>
				</ul>
			</div>
			<p className="text-muted-foreground py-1 sm:ml-auto">© 2026</p>
		</footer>
	);
}
