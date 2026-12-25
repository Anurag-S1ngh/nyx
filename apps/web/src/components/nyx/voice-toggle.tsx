"use client";

import { Button } from "@nyx/ui/components/button";
import { Volume2, VolumeX } from "lucide-react";
import { useSyncExternalStore } from "react";

import { setVoiceEnabled, subscribeVoice, voiceEnabled } from "@/lib/speech";

export function VoiceToggle() {
	const on = useSyncExternalStore(subscribeVoice, voiceEnabled, () => true);
	return (
		<Button
			className="h-9 gap-2 px-3.5 text-[15px]"
			aria-pressed={on}
			onClick={() => setVoiceEnabled(!on)}
			title="Turn off if you use a screen reader, so it reads everything instead"
		>
			{on ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
			Nyx voice {on ? "on" : "off"}
		</Button>
	);
}
