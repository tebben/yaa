import { hexRgb, recolourRing } from "@yaa/desktop/ring-colour";
import { describe, expect, it } from "vitest";

const ring = hexRgb("#8fa0e8");
const background = hexRgb("#0b0d12");
const stem = hexRgb("#d4d7dd");
const to = hexRgb("#ff0000");

// One BGRA pixel per colour.
const bitmap = (...pixels: (readonly [number, number, number])[]) =>
	Uint8Array.from(pixels.flatMap(([r, g, b]) => [b, g, r, 255]));

describe("recolourRing", () => {
	it("recolours the ring and its blends with the background, and nothing else", () => {
		const half: [number, number, number] = [
			(ring[0] + background[0]) / 2,
			(ring[1] + background[1]) / 2,
			(ring[2] + background[2]) / 2,
		];
		const out = recolourRing(bitmap(ring, half, background, stem), {
			ring,
			background,
			to,
		});
		expect([...out]).toEqual([
			...bitmap(to),
			...bitmap([133, 7, 9]),
			...bitmap(background),
			...bitmap(stem),
		]);
	});
});
