"use client";

import { Button } from "@nyx/ui/components/button";
import { useEffect, useRef, useState } from "react";

import {
	brightness,
	loadImage,
	sharpness,
	toCanvas,
	toJpeg,
} from "@/lib/photo";
import { checkFrame, loadPose } from "@/lib/pose";
import { say } from "@/lib/speech";

type Props = {
	onPhoto: (photo: Blob) => void;
	busy: boolean;
	error: string | null;
};

type Mode = "choose" | "camera" | "preview";

const CHECK_EVERY_MS = 400;
const GOOD_CHECKS_TO_CAPTURE = 3;
const REPEAT_CUE_MS = 4000;

export function CaptureStep({ onPhoto, busy, error }: Props) {
	const [mode, setMode] = useState<Mode>("choose");
	const [cue, setCue] = useState("");
	const [photo, setPhoto] = useState<{
		blob: Blob;
		url: string;
		warning?: string;
	} | null>(null);
	const videoRef = useRef<HTMLVideoElement>(null);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const fileRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		headingRef.current?.focus();
		say(
			"Now a photo of you, from head to feet, facing the camera. Choose Use the camera and I'll guide you with my voice. Or choose Pick a photo to use one you already have.",
		);
	}, []);

	useEffect(
		() => () => {
			if (photo) URL.revokeObjectURL(photo.url);
		},
		[photo],
	);

	// Guided camera: check framing a few times a second, speak the one thing to fix,
	// and take the picture by itself once you've been in a good position for a moment.
	useEffect(() => {
		if (mode !== "camera") return;
		let stream: MediaStream | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let stopped = false;
		let goodChecks = 0;
		let lastCue = "";
		let lastSpokenAt = 0;

		const speakCue = (text: string) => {
			setCue(text);
			const now = Date.now();
			if (text !== lastCue || now - lastSpokenAt > REPEAT_CUE_MS) {
				lastCue = text;
				lastSpokenAt = now;
				say(text);
			}
		};

		async function captureSharpest(video: HTMLVideoElement) {
			let best: HTMLCanvasElement | null = null;
			let bestScore = -1;
			for (let i = 0; i < 5; i++) {
				const frame = toCanvas(video, video.videoWidth, video.videoHeight);
				const score = sharpness(frame);
				if (score > bestScore) [best, bestScore] = [frame, score];
				await new Promise((r) => setTimeout(r, 150));
			}
			if (!best) return;
			const blob = await toJpeg(best);
			setPhoto({ blob, url: URL.createObjectURL(blob) });
			setMode("preview");
			say("Got it. Press Use this photo, or Take another.");
		}

		(async () => {
			try {
				speakCue(
					"Starting the camera. Prop your phone or laptop up, then step back so I can see all of you.",
				);
				stream = await navigator.mediaDevices.getUserMedia({
					video: {
						facingMode: "user",
						width: { ideal: 1920 },
						height: { ideal: 1080 },
					},
					audio: false,
				});
				const video = videoRef.current;
				if (!video || stopped) return;
				video.srcObject = stream;
				await video.play();
				const pose = await loadPose("VIDEO");

				const tick = async () => {
					if (stopped || !video.videoWidth) {
						timer = setTimeout(tick, CHECK_EVERY_MS);
						return;
					}
					const frame = toCanvas(
						video,
						video.videoWidth,
						video.videoHeight,
						320,
					);
					const check = checkFrame(
						pose.detectForVideo(video, performance.now()),
						brightness(frame),
					);
					speakCue(check.cue);
					goodChecks = check.ok ? goodChecks + 1 : 0;
					if (goodChecks >= GOOD_CHECKS_TO_CAPTURE) {
						stopped = true;
						await captureSharpest(video);
						return;
					}
					timer = setTimeout(tick, CHECK_EVERY_MS);
				};
				tick();
			} catch {
				speakCue(
					"I couldn't open the camera. Check that this site may use it, or choose Pick a photo instead.",
				);
				setMode("choose");
			}
		})();

		return () => {
			stopped = true;
			clearTimeout(timer);
			for (const track of stream?.getTracks() ?? []) track.stop();
		};
	}, [mode]);

	async function pickFile(file: File | undefined) {
		if (!file) return;
		try {
			const img = await loadImage(file);
			const canvas = toCanvas(img, img.naturalWidth, img.naturalHeight);
			URL.revokeObjectURL(img.src);
			let warning: string | undefined;
			try {
				const pose = await loadPose("IMAGE");
				const check = checkFrame(pose.detect(canvas), brightness(canvas));
				if (!check.ok) warning = `This photo may not work well. ${check.cue}`;
			} catch {
				// Pose check is a helper, not a gate. Clothsy will still validate the photo.
			}
			const blob = await toJpeg(canvas);
			setPhoto({ blob, url: URL.createObjectURL(blob), warning });
			setMode("preview");
			say(
				`${warning ?? "Photo loaded."} Press Use this photo, or Take another.`,
			);
		} catch (e) {
			say(
				e instanceof Error
					? e.message
					: "That file didn't work. Try another photo.",
			);
		}
	}

	return (
		<section
			aria-labelledby="capture-heading"
			className="mx-auto grid max-w-xl gap-6 py-8"
		>
			<h1
				id="capture-heading"
				ref={headingRef}
				tabIndex={-1}
				className="nyx-display text-4xl outline-none sm:text-[44px]"
			>
				Your photo
			</h1>

			{mode === "choose" && (
				<>
					<p>
						We need one photo of just you, from head to feet, facing the camera,
						in good light.
					</p>
					<div className="flex flex-wrap gap-3">
						<Button
							className="h-12 px-6 text-base"
							onClick={() => setMode("camera")}
						>
							Use the camera
						</Button>
						<Button
							variant="outline"
							className="h-12 px-6 text-base"
							onClick={() => fileRef.current?.click()}
						>
							Pick a photo
						</Button>
					</div>
					<input
						ref={fileRef}
						type="file"
						accept="image/jpeg,image/png,image/webp,image/heic"
						className="sr-only"
						tabIndex={-1}
						aria-hidden
						onChange={(e) => pickFile(e.target.files?.[0])}
					/>
				</>
			)}

			{mode === "camera" && (
				<div className="grid gap-4">
					{/* Mirrored like a mirror; the photo itself is not mirrored. */}
					<video
						ref={videoRef}
						muted
						playsInline
						aria-hidden
						className="mx-auto max-h-[60vh] -scale-x-100 rounded-3xl bg-black"
					/>
					<p className="text-xl font-medium">{cue}</p>
					<Button
						variant="outline"
						className="h-12 px-6 text-base"
						onClick={() => setMode("choose")}
					>
						Stop the camera
					</Button>
				</div>
			)}

			{mode === "preview" && photo && (
				<div className="grid gap-4">
					{/* biome-ignore lint/performance/noImgElement: a local blob preview, not an optimisable asset */}
					<img
						src={photo.url}
						alt="You, as you will appear in the try-on"
						className="mx-auto max-h-[60vh] rounded-3xl"
					/>
					{photo.warning && <p className="font-medium">{photo.warning}</p>}
					<div className="flex flex-wrap gap-3">
						<Button
							className="h-12 px-6 text-base"
							disabled={busy}
							onClick={() => onPhoto(photo.blob)}
						>
							{busy ? "Uploading…" : "Use this photo"}
						</Button>
						<Button
							variant="outline"
							className="h-12 px-6 text-base"
							disabled={busy}
							onClick={() => {
								setPhoto(null);
								setMode("choose");
							}}
						>
							Take another
						</Button>
					</div>
				</div>
			)}

			{error && <p className="text-destructive font-medium">{error}</p>}
		</section>
	);
}
