"use client";

import { Button } from "@nyx/ui/components/button";
import { Volume2, VolumeX } from "lucide-react";
import { useSyncExternalStore } from "react";

import { setVoiceEnabled, subscribeVoice, voiceEnabled } from "@/lib/speech";

export function VoiceToggle() {
	const on = useSyncExternalStore(subscribeVoice, voiceEnabled, () => true);
	return (
		<Button
			variant="outline"
			className="h-11 gap-2 px-3 text-sm"
			aria-pressed={on}
			onClick={() => setVoiceEnabled(!on)}
			title="Turn off if you use a screen reader, so it reads everything instead"
		>
			{on ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
			Nyx voice {on ? "on" : "off"}
		</Button>
	);
}
