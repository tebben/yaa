// What every game shares: a fixed field in art pixels, scaled by the largest
// whole number that fits the window, so a score means the same on any
// screen; and the shaft in its middle where Yap plays.

export const FIELD_W = 240;
export const FIELD_H = 150;
export const SHAFT_X = 60;
export const SHAFT_W = 120;

// A random number generator from a seed (mulberry32), so a run can be told
// by its number.
export const seeded = (seed: number) => {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

// A number from 0 to 1 for each whole number, for scenery that must look the
// same each time it scrolls past.
export const hash = (n: number) => {
	let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
	h ^= h >>> 13;
	h = Math.imul(h, 0xc2b2ae35);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Points that float up from where they were won, in world pixels.
export type Pop = { text: string; x: number; y: number; t: number };

// A line of a banner: what on the left, a value on the right, and a colour.
export type Line = readonly [string, string, string?];

export type GameState = "ready" | "play" | "over";
