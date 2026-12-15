"use client";

import type {
	NormalizedLandmark,
	PoseLandmarker,
	PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const MODEL =
	"https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

const loaders = new Map<"VIDEO" | "IMAGE", Promise<PoseLandmarker>>();

/** Loads once per mode, in the browser only. */
export function loadPose(mode: "VIDEO" | "IMAGE"): Promise<PoseLandmarker> {
	let loader = loaders.get(mode);
	if (!loader) {
		loader = (async () => {
			const { FilesetResolver, PoseLandmarker } = await import(
				"@mediapipe/tasks-vision"
			);
			const files = await FilesetResolver.forVisionTasks(WASM);
			return PoseLandmarker.createFromOptions(files, {
				baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
				runningMode: mode,
				numPoses: 2,
			});
		})();
		loaders.set(mode, loader);
	}
	return loader;
}

export type FrameCheck = { ok: boolean; cue: string };

// MediaPipe pose landmark indexes.
const NOSE = 0;
const LEFT_SHOULDER = 11;
const RIGHT_SHOULDER = 12;
const LEFT_HIP = 23;
const RIGHT_HIP = 24;
const FEET = [27, 28, 29, 30, 31, 32];

const seen = (p: NormalizedLandmark | undefined) =>
	!!p && (p.visibility ?? 1) > 0.5;

/**
 * What Clothsy needs: exactly one adult, head to feet, facing the camera, lit.
 * Returns the single most useful thing to fix, phrased to be spoken.
 * Coordinates are of the raw (unmirrored) camera image, so a person on the
 * image's left has stepped to their own right.
 */
export function checkFrame(
	result: PoseLandmarkerResult,
	brightness: number,
): FrameCheck {
	const poses = result.landmarks;
	if (poses.length === 0)
		return {
			ok: false,
			cue: "I can't see anyone yet. Step into view of the camera.",
		};
	if (poses.length > 1)
		return {
			ok: false,
			cue: "I can see more than one person. Make sure only you are in the picture.",
		};
	const p = poses[0] ?? [];

	if (brightness < 55)
		return {
			ok: false,
			cue: "It's quite dark. Face a window or turn on a light.",
		};

	const nose = p[NOSE];
	if (!seen(nose) || (nose?.y ?? 0) < 0.06) {
		return {
			ok: false,
			cue: "Your head is cut off. Step back, or tilt the camera up a little.",
		};
	}
	const feet = FEET.map((i) => p[i]).filter(seen);
	const lowest = Math.max(...feet.map((f) => f?.y ?? 0));
	if (feet.length < 2 || lowest > 0.98) {
		return {
			ok: false,
			cue: "Your feet are cut off. Step back until I can see them.",
		};
	}
	if (lowest - (nose?.y ?? 0) < 0.55)
		return { ok: false, cue: "You're a little far away. Take a step closer." };

	const hipX = ((p[LEFT_HIP]?.x ?? 0.5) + (p[RIGHT_HIP]?.x ?? 0.5)) / 2;
	if (hipX < 0.3) return { ok: false, cue: "Move a little to your left." };
	if (hipX > 0.7) return { ok: false, cue: "Move a little to your right." };

	// Facing the camera: both shoulders visible and reasonably far apart.
	const ls = p[LEFT_SHOULDER];
	const rs = p[RIGHT_SHOULDER];
	if (!seen(ls) || !seen(rs) || Math.abs((ls?.x ?? 0) - (rs?.x ?? 0)) < 0.08) {
		return { ok: false, cue: "Turn to face the camera." };
	}
	return { ok: true, cue: "That's good. Hold still." };
}
