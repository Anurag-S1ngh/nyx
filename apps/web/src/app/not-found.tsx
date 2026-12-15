import Link from "next/link";

export default function NotFound() {
	return (
		<section className="grid gap-4">
			<h1 className="text-3xl font-semibold">Page not found</h1>
			<p>
				<Link href="/" className="underline underline-offset-4">
					Go to the fitting room
				</Link>
			</p>
		</section>
	);
}
