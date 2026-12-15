"use client";

/**
 * One voice for the whole app.
 *
 * With "Nyx voice" on, messages are spoken with the browser's speech synthesis.
 * With it off (for screen reader users), the same messages go to a polite live
 * region instead, so the screen reader reads them and nothing talks twice.
 */

const STORAGE_KEY = "nyx-voice";
const listeners = new Set<() => void>();

export function voiceEnabled(): boolean {
	if (typeof window === "undefined") return true;
	return localStorage.getItem(STORAGE_KEY) !== "off";
}

export function setVoiceEnabled(on: boolean) {
	localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
	if (!on) stopSpeaking();
	for (const listener of listeners) listener();
}

export function subscribeVoice(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function stopSpeaking() {
	if (typeof window !== "undefined" && "speechSynthesis" in window)
		window.speechSynthesis.cancel();
}

/** Write to the live region. Cleared first so a repeated message is read again. */
function announce(text: string) {
	const region = document.getElementById("nyx-live");
	if (!region) return;
	region.textContent = "";
	setTimeout(() => {
		region.textContent = text;
	}, 50);
}

/**
 * Say something. Resolves when speech ends (or straight away when voice is off).
 * `interrupt` cuts off whatever is being said; queue for things that follow on.
 */
export function say(text: string, { interrupt = true } = {}): Promise<void> {
	if (typeof window === "undefined") return Promise.resolve();
	if (!voiceEnabled() || !("speechSynthesis" in window)) {
		announce(text);
		return Promise.resolve();
	}
	if (interrupt) window.speechSynthesis.cancel();
	const utterance = new SpeechSynthesisUtterance(text);
	utterance.rate = 1;
	return new Promise((resolve) => {
		utterance.onend = () => resolve();
		utterance.onerror = () => resolve();
		window.speechSynthesis.speak(utterance);
	});
}

type Recognition = {
	lang: string;
	interimResults: boolean;
	maxAlternatives: number;
	onresult:
		| ((event: {
				results: ArrayLike<ArrayLike<{ transcript: string }>>;
		  }) => void)
		| null;
	onerror: ((event: { error: string }) => void) | null;
	onend: (() => void) | null;
	start: () => void;
	stop: () => void;
};

type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
	if (typeof window === "undefined") return null;
	const w = window as unknown as {
		SpeechRecognition?: RecognitionCtor;
		webkitSpeechRecognition?: RecognitionCtor;
	};
	return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canListen = () => recognitionCtor() !== null;

/**
 * Listen for one phrase. Resolves with the transcript, or "" if nothing was
 * heard. Call the returned `stop` to end early (push-to-talk release).
 */
export function listen(): { result: Promise<string>; stop: () => void } {
	const Ctor = recognitionCtor();
	if (!Ctor) return { result: Promise.resolve(""), stop: () => {} };
	stopSpeaking();
	const recognition = new Ctor();
	recognition.lang = navigator.language || "en-US";
	recognition.interimResults = false;
	recognition.maxAlternatives = 1;
	const result = new Promise<string>((resolve) => {
		let heard = "";
		recognition.onresult = (event) => {
			heard = Array.from(event.results)
				.map((r) => r[0]?.transcript ?? "")
				.join(" ")
				.trim();
		};
		recognition.onerror = () => resolve(heard);
		recognition.onend = () => resolve(heard);
	});
	recognition.start();
	return { result, stop: () => recognition.stop() };
}
