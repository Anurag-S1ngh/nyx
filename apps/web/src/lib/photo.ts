"use client";

const MAX_SIDE = 1600;

/** Draw a source into a canvas no larger than `maxSide` on its long edge. */
export function toCanvas(
	source: CanvasImageSource,
	width: number,
	height: number,
	maxSide = MAX_SIDE,
) {
	const scale = Math.min(1, maxSide / Math.max(width, height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(width * scale);
	canvas.height = Math.round(height * scale);
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas is not available.");
	ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
	return canvas;
}

/**
 * Re-encode as JPEG. Going through a canvas drops all camera metadata,
 * including GPS location, before the photo leaves the device.
 */
export function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(blob) =>
				blob ? resolve(blob) : reject(new Error("Could not encode the photo.")),
			"image/jpeg",
			0.9,
		),
	);
}

/** Sharpness score: variance of a Laplacian over a small greyscale copy. Higher is sharper. */
export function sharpness(canvas: HTMLCanvasElement): number {
	const small = toCanvas(canvas, canvas.width, canvas.height, 200);
	const ctx = small.getContext("2d");
	if (!ctx) return 0;
	const { data, width, height } = ctx.getImageData(
		0,
		0,
		small.width,
		small.height,
	);
	const grey = new Float32Array(width * height);
	for (let i = 0; i < grey.length; i++) {
		grey[i] =
			0.299 * (data[i * 4] ?? 0) +
			0.587 * (data[i * 4 + 1] ?? 0) +
			0.114 * (data[i * 4 + 2] ?? 0);
	}
	let sum = 0;
	let sumSq = 0;
	let n = 0;
	for (let y = 1; y < height - 1; y++) {
		for (let x = 1; x < width - 1; x++) {
			const i = y * width + x;
			const lap =
				4 * (grey[i] ?? 0) -
				(grey[i - 1] ?? 0) -
				(grey[i + 1] ?? 0) -
				(grey[i - width] ?? 0) -
				(grey[i + width] ?? 0);
			sum += lap;
			sumSq += lap * lap;
			n++;
		}
	}
	return n ? sumSq / n - (sum / n) ** 2 : 0;
}

/** Average brightness 0–255, for the "too dark" cue. */
export function brightness(canvas: HTMLCanvasElement): number {
	const small = toCanvas(canvas, canvas.width, canvas.height, 64);
	const ctx = small.getContext("2d");
	if (!ctx) return 128;
	const { data } = ctx.getImageData(0, 0, small.width, small.height);
	let total = 0;
	for (let i = 0; i < data.length; i += 4) {
		total +=
			0.299 * (data[i] ?? 0) +
			0.587 * (data[i + 1] ?? 0) +
			0.114 * (data[i + 2] ?? 0);
	}
	return total / (data.length / 4);
}

export function loadImage(file: Blob): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () =>
			reject(new Error("That file isn't a photo we can open."));
		img.src = URL.createObjectURL(file);
	});
}
