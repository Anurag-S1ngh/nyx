"use client";

import { Button } from "@nyx/ui/components/button";
import { useEffect, useId, useRef, useState } from "react";

import { errorInfo } from "@/lib/errors";
import { canListen, listen, say } from "@/lib/speech";
import { client } from "@/utils/orpc";

export const CONSENT_STATEMENT =
	"I am 18 or older. I agree that Nyx may send my photo to Clothsy AI, a virtual try-on service, to make try-on images of me. My photo is kept for up to 35 days, and I can delete it at any time.";
const CONSENT_VERSION = "v1";

type Props = {
	onConsented: (consentId: string) => void;
	onSample: () => void;
};

export function ConsentStep({ onConsented, onSample }: Props) {
	const [adult, setAdult] = useState(false);
	const [busy, setBusy] = useState(false);
	const [listening, setListening] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const checkboxId = useId();

	useEffect(() => {
		headingRef.current?.focus();
		say(
			`Before we take your photo, here is what you're agreeing to. ${CONSENT_STATEMENT} To agree, press the I agree button${canListen() ? ", or press Say I agree and say the words I agree" : ""}. Or choose Try with a sample model to try Nyx without your photo.`,
		);
	}, []);

	async function agree(method: "typed" | "spoken") {
		setBusy(true);
		setError(null);
		try {
			const { consentId } = await client.recordConsent({
				method,
				statement: CONSENT_STATEMENT,
				statementVersion: CONSENT_VERSION,
				adult: true,
			});
			onConsented(consentId);
		} catch (e) {
			const { message } = errorInfo(e);
			setError(message);
			say(message);
		} finally {
			setBusy(false);
		}
	}

	async function agreeBySpeech() {
		setListening(true);
		await say("Listening. Say I agree.");
		const heard = (await listen().result).toLowerCase();
		setListening(false);
		if (/\bi agree\b/.test(heard)) return agree("spoken");
		const message = heard
			? `I heard "${heard}". To agree, say the words I agree.`
			: "I didn't hear anything. Try again.";
		setError(message);
		say(message);
	}

	return (
		<section
			aria-labelledby="consent-heading"
			className="mx-auto grid max-w-xl gap-6 py-8"
		>
			<h1
				id="consent-heading"
				ref={headingRef}
				tabIndex={-1}
				className="nyx-display text-4xl outline-none sm:text-[44px]"
			>
				Before your photo
			</h1>
			<p>
				Nyx puts clothes on a photo of you, then tells you how they fit: where
				the sleeves end, where the hem lands, and where it's close or loose. It
				also tells you when the picture can't be trusted.
			</p>
			<blockquote className="bg-card rounded-xl p-6">
				{CONSENT_STATEMENT}
			</blockquote>

			<div className="flex items-center gap-3">
				<input
					id={checkboxId}
					type="checkbox"
					className="size-6 shrink-0 accent-current"
					checked={adult}
					onChange={(e) => setAdult(e.target.checked)}
				/>
				<label htmlFor={checkboxId}>
					I am 18 or older and I agree to the statement above.
				</label>
			</div>

			<div className="flex flex-wrap gap-3">
				<Button
					className="h-12 px-6 text-base"
					disabled={!adult || busy}
					onClick={() => agree("typed")}
				>
					I agree
				</Button>
				{canListen() && (
					<Button
						variant="outline"
						className="h-12 px-6 text-base"
						disabled={busy || listening}
						onClick={agreeBySpeech}
					>
						{listening ? "Listening…" : "Say “I agree”"}
					</Button>
				)}
			</div>
			{error && (
				<p role="alert" className="text-destructive">
					{error}
				</p>
			)}

			<div className="border-t pt-6">
				<p className="mb-3">Not ready to use your photo?</p>
				<Button
					variant="secondary"
					className="h-12 px-6 text-base"
					onClick={onSample}
				>
					Try with a sample model
				</Button>
				<p className="text-muted-foreground mt-2 text-base">
					The sample model is an AI-generated person, not a real one.
				</p>
			</div>
		</section>
	);
}
