import Link from "next/link";

export default function NotFound() {
	return (
		<section className="grid gap-4">
			<h1 className="nyx-display text-4xl sm:text-[44px]">Page not found</h1>
			<p>
				<Link href="/" className="underline underline-offset-4">
					Go to the fitting room
				</Link>
			</p>
		</section>
	);
}
