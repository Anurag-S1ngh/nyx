"use client";

import { Button } from "@nyx/ui/components/button";
import { useId, useState } from "react";

import { errorInfo } from "@/lib/errors";
import { canListen, listen, say } from "@/lib/speech";
import { client } from "@/utils/orpc";

const SUGGESTIONS = [
	"Is it tight at the waist?",
	"Where do the sleeves end?",
	"How long is it?",
	"Can I tuck it in?",
	"What's it made of?",
];

type QA = { question: string; answer: string };

/** Follow-up questions, answered from the stored report. No new try-on, no credits. */
export function AskPanel({ tryOnId }: { tryOnId: string }) {
	const [question, setQuestion] = useState("");
	const [log, setLog] = useState<QA[]>([]);
	const [state, setState] = useState<"idle" | "listening" | "asking">("idle");
	const inputId = useId();

	async function ask(q: string) {
		const text = q.trim();
		if (!text) return;
		setState("asking");
		try {
			const { answer } = await client.askAboutTryOn({
				tryOnId,
				question: text,
			});
			setLog((l) => [{ question: text, answer }, ...l]);
			setQuestion("");
			say(answer);
		} catch (e) {
			say(errorInfo(e).message);
		} finally {
			setState("idle");
		}
	}

	async function askByVoice() {
		setState("listening");
		await say("Ask your question.");
		const heard = await listen().result;
		if (!heard) {
			setState("idle");
			say("I didn't catch that. Try again, or type your question.");
			return;
		}
		await ask(heard);
	}

	return (
		<section aria-labelledby="ask-heading" className="grid gap-4 border-t pt-6">
			<h2 id="ask-heading" className="nyx-display text-[28px]">
				Ask about it
			</h2>
			<p className="text-base">
				Answers come from this try-on's report and the shop's details. Asking is
				free.
			</p>

			<div className="flex flex-wrap gap-3">
				{canListen() && (
					<Button
						className="h-12 px-6 text-base"
						disabled={state !== "idle"}
						onClick={askByVoice}
					>
						{state === "listening" ? "Listening…" : "Ask with your voice"}
					</Button>
				)}
				<Button
					variant="outline"
					className="h-12 px-6 text-base"
					disabled={state !== "idle"}
					onClick={() => ask("What can I ask?")}
				>
					What can I ask?
				</Button>
			</div>

			<form
				className="flex flex-wrap gap-3"
				onSubmit={(e) => {
					e.preventDefault();
					ask(question);
				}}
			>
				<label htmlFor={inputId} className="w-full">
					Or type a question
				</label>
				<input
					id={inputId}
					value={question}
					onChange={(e) => setQuestion(e.target.value)}
					maxLength={300}
					autoComplete="off"
					className="border-input h-12 min-w-0 flex-1 rounded-full border bg-transparent px-5 text-base"
				/>
				<Button
					type="submit"
					className="h-12 px-6 text-base"
					disabled={state !== "idle" || !question.trim()}
				>
					Ask
				</Button>
			</form>

			<div>
				<p className="mb-2 text-base">Or pick one:</p>
				<ul className="flex flex-wrap gap-2">
					{SUGGESTIONS.map((s) => (
						<li key={s}>
							<Button
								variant="secondary"
								className="h-11 px-4 text-base"
								disabled={state !== "idle"}
								onClick={() => ask(s)}
							>
								{s}
							</Button>
						</li>
					))}
				</ul>
			</div>

			{log.length > 0 && (
				<ol aria-label="Your questions and answers" className="grid gap-3">
					{log.map((qa, i) => (
						<li
							key={`${log.length - i}`}
							className="bg-card rounded-xl px-5 py-3.5"
						>
							<p className="font-medium">{qa.question}</p>
							<p>{qa.answer}</p>
						</li>
					))}
				</ol>
			)}
		</section>
	);
}
