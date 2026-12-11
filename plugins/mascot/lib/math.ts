// Small numeric helpers the engine shares.

export type Point = readonly [number, number];

// An RGB colour, each channel 0 to 255.
export type Rgb = readonly [number, number, number];

export const TAU = Math.PI * 2;

export const clamp = (value: number, low: number, high: number) =>
	Math.max(low, Math.min(high, value));

export const lerp = (from: number, to: number, t: number) =>
	from + (to - from) * t;

// Moves `value` towards `target` by at most `step`.
export const approach = (value: number, target: number, step: number) =>
	value < target
		? Math.min(value + step, target)
		: Math.max(value - step, target);

// Slow at both ends.
export const ease = (t: number) =>
	t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
	lerp(a[0], b[0], t),
	lerp(a[1], b[1], t),
	lerp(a[2], b[2], t),
];

export const WHITE: Rgb = [255, 255, 255];
export const BLACK: Rgb = [0, 0, 0];

// A source of numbers in [0, 1), so tests can make the engine repeatable.
export type Random = () => number;

export const between = (random: Random, low: number, high: number) =>
	low + random() * (high - low);

// The list's item at `index`, wrapping around at both ends; the engine's
// lists are never empty where it reads them.
export const item = <T>(list: readonly T[], index: number): T => {
	const found = list[((index % list.length) + list.length) % list.length];
	if (found === undefined) throw new Error("Read from an empty list");
	return found;
};

export const oneOf = <T>(random: Random, list: readonly T[]): T =>
	item(list, Math.floor(random() * list.length));
