import type { Metadata } from "next";

import { DeleteMyData } from "@/components/nyx/delete-my-data";

export const metadata: Metadata = { title: "Privacy: Nyx" };

export default function Privacy() {
	return (
		<article className="grid gap-5">
			<h1 className="text-3xl font-semibold">Your photo and your privacy</h1>

			<h2 className="text-2xl font-semibold">What we do with your photo</h2>
			<ul className="list-disc space-y-2 pl-6">
				<li>
					We only take a photo after you agree. We record when and how you
					agreed.
				</li>
				<li>
					Your browser shrinks the photo and re-saves it before sending it. That
					removes hidden details such as where it was taken.
				</li>
				<li>
					We send it to Clothsy AI, a virtual try-on service, to make the try-on
					images. Clothsy deletes uploaded photos automatically within 35 days.
				</li>
				<li>
					We keep your photo and your try-ons on our server only so you can see
					them again. Nobody else sees them.
				</li>
				<li>
					Each try-on is described by an AI vision model so Nyx can tell you how
					it fits. The image is sent to that model for this purpose only.
				</li>
				<li>
					Adults only. Please don't use a photo of anyone else, or of anyone
					under 18.
				</li>
			</ul>

			<h2 className="text-2xl font-semibold">AI-made images</h2>
			<p>
				Every try-on is an AI-generated preview, and we say so on screen and out
				loud. The file also carries a hidden label that marks it as AI-made. The
				real fit, colour and drape may differ.
			</p>

			<h2 className="text-2xl font-semibold">Delete everything</h2>
			<p>
				This deletes your photo and every try-on made from it on this device's
				session, and withdraws your agreement.
			</p>
			<DeleteMyData />
		</article>
	);
}
