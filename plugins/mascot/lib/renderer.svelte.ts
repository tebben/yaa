// Draws Yap over the window on two canvases: the pixels, and the bloom of
// what glows, which the page blends in as light. An art pixel is a whole
// number of device pixels, so nothing is resampled unevenly. Only the part
// of the window that changed is drawn again, and nothing when a frame looks
// the same as the last.
import type { Rgb } from "./math.ts";
import { type Canvas, canvas, clear, paint } from "./paint.ts";
import { emptyBox, type PixelBox } from "./raster.ts";
import type { Yap } from "./yap.ts";

// How far the bloom spreads past what glows, in art pixels.
const BLOOM_MARGIN = 8;
const BLOOM: readonly (readonly [number, number])[] = [
	[5, 0.7],
	[2.2, 0.9],
	[0.7, 0.55],
];

const context = (element: HTMLCanvasElement) => {
	const found = element.getContext("2d");
	if (found === null) throw new Error("No 2D canvas to draw Yap on");
	return found;
};

const union = (a: PixelBox, b: PixelBox): PixelBox => ({
	left: Math.min(a.left, b.left),
	top: Math.min(a.top, b.top),
	right: Math.max(a.right, b.right),
	bottom: Math.max(a.bottom, b.bottom),
});

// A hash of the box's pixels, to tell a frame that changed nothing.
const fingerprint = (c: Canvas, box: PixelBox) => {
	let hash =
		2166136261 ^
		box.left ^
		(box.top << 8) ^
		(box.right << 16) ^
		(box.bottom << 24);
	if (box.right < box.left) return hash;
	for (let j = box.top; j <= box.bottom; j++) {
		for (
			let i = (j * c.width + box.left) * 4;
			i < (j * c.width + box.right + 1) * 4;
			i++
		) {
			hash = Math.imul(hash ^ (c.image[i] ?? 0), 16777619);
		}
	}
	return hash;
};

export type Renderer = {
	// Sizes the canvases to the window: `unit` CSS pixels to an art pixel and
	// `scale` device pixels to it.
	resize(width: number, height: number, unit: number, scale: number): void;
	// How bright the bloom is, 1 as designed; the next frame draws it again.
	setBrightness(level: number): void;
	draw(yap: Yap, glow: Rgb): void;
};

export const createRenderer = (
	sprite: HTMLCanvasElement,
	light: HTMLCanvasElement,
): Renderer => {
	const spriteContext = context(sprite);
	const lightContext = context(light);
	const low = document.createElement("canvas");
	const lowGlow = document.createElement("canvas");
	const bloom = document.createElement("canvas");
	const lowContext = context(low);
	const lowGlowContext = context(lowGlow);
	const bloomContext = context(bloom);
	let pixels = canvas(1, 1);
	let image = new ImageData(1, 1);
	let glowImage = new ImageData(1, 1);
	let scale = 1;
	let drawn = emptyBox();
	let last = 0;
	let brightness = 1;

	const inside = (box: PixelBox, margin: number) => ({
		x: Math.max(0, box.left - margin),
		y: Math.max(0, box.top - margin),
		right: Math.min(pixels.width, box.right + 1 + margin),
		bottom: Math.min(pixels.height, box.bottom + 1 + margin),
	});

	return {
		resize(width, height, unit, nextScale) {
			const columns = Math.ceil(width / unit);
			const rows = Math.ceil(height / unit);
			scale = nextScale;
			for (const element of [sprite, light]) {
				element.width = columns * scale;
				element.height = rows * scale;
				element.style.width = `${columns * unit}px`;
				element.style.height = `${rows * unit}px`;
			}
			for (const element of [low, lowGlow, bloom]) {
				element.width = columns;
				element.height = rows;
			}
			pixels = canvas(columns, rows);
			image = new ImageData(pixels.image, columns, rows);
			glowImage = new ImageData(pixels.glow, columns, rows);
			drawn = emptyBox();
			last = 0;
			spriteContext.imageSmoothingEnabled = false;
		},
		setBrightness(level) {
			if (level === brightness) return;
			brightness = level;
			last = 0;
		},
		draw(yap, glow) {
			clear(pixels, drawn);
			const box = paint(pixels, yap, glow);
			const hash =
				fingerprint(pixels, box) ^ (glow[0] << 16) ^ (glow[1] << 8) ^ glow[2];
			const previous = drawn;
			drawn = box;
			if (hash === last) return;
			last = hash;
			const dirty = union(previous, box);
			if (dirty.right < dirty.left) return;
			const area = inside(dirty, 1);
			const w = area.right - area.x;
			const h = area.bottom - area.y;
			lowContext.putImageData(image, 0, 0, area.x, area.y, w, h);
			spriteContext.imageSmoothingEnabled = false;
			spriteContext.clearRect(
				area.x * scale,
				area.y * scale,
				w * scale,
				h * scale,
			);
			spriteContext.drawImage(
				low,
				area.x,
				area.y,
				w,
				h,
				area.x * scale,
				area.y * scale,
				w * scale,
				h * scale,
			);
			const halo = inside(dirty, BLOOM_MARGIN);
			const hw = halo.right - halo.x;
			const hh = halo.bottom - halo.y;
			lowGlowContext.putImageData(glowImage, 0, 0, halo.x, halo.y, hw, hh);
			lightContext.clearRect(
				halo.x * scale,
				halo.y * scale,
				hw * scale,
				hh * scale,
			);
			lightContext.imageSmoothingEnabled = true;
			for (const [radius, strength] of BLOOM) {
				// The whole bloom canvas, not just the halo: on the GPU a scaled
				// copy of part of a canvas samples a little past that part's
				// edges, and light left there from earlier frames shows as thin
				// lines along them.
				bloomContext.clearRect(0, 0, bloom.width, bloom.height);
				bloomContext.filter = `blur(${radius}px)`;
				bloomContext.drawImage(
					lowGlow,
					halo.x,
					halo.y,
					hw,
					hh,
					halo.x,
					halo.y,
					hw,
					hh,
				);
				bloomContext.filter = "none";
				lightContext.globalAlpha = Math.min(1, strength * brightness);
				lightContext.drawImage(
					bloom,
					halo.x,
					halo.y,
					hw,
					hh,
					halo.x * scale,
					halo.y * scale,
					hw * scale,
					hh * scale,
				);
			}
			lightContext.globalAlpha = 1;
		},
	};
};
