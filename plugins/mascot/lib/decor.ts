// What grows on the panels' tops in Yap's form, in art pixels: goo and
// drips for the drop, grass, ferns, bones, mushrooms and moss for the dino,
// snow, icicles, rune stones and pines for the viking, and the viking's
// snowfall over the window. Pure, so the page decides where pixels go.
import type { FormId } from "./forms.ts";
import type { Random } from "./math.ts";

// Puts one art pixel in a colour a canvas can fill with.
export type Put = (x: number, y: number, colour: string) => void;

// How far along a panel the decorations have grown, 0 to 1 at x.
export type Shown = (x: number) => number;

const GOO = ["#0b1d29", "#133a52", "#1f5c80", "#3d8fb7", "#7cc4e4"] as const;
const LEAF = ["#1d3a1a", "#2f5c26", "#4b8a37", "#79b957", "#a9dc7c"] as const;
const SNOW = ["#5c6f8f", "#9fb3cf", "#dbe6f5", "#ffffff"] as const;
const ICE = ["#4f86b8", "#8cc5ec", "#d6f0ff"] as const;
const BONE = ["#77654a", "#cbb992", "#f5ebd2"] as const;
const STONE = ["#30364a", "#4a5269", "#6b7590"] as const;
const PINE = ["#1f4a3a", "#2c6650"] as const;
const CAP = ["#c4453a", "#e0685c"] as const;
const FLAKE = "rgba(219, 230, 245, 0.55)";

// Decorations start this far in from a panel's ends.
export const DECOR_INSET = 3;
// How fast the decorations grow out from Yap, in art pixels a second, and
// how far behind their front they are full grown.
const GROW_SPEED = 160;
const GROW_SPREAD = 20;
const SNOWFLAKES = 40;

// The same random numbers every time from the same seed.
export const seeded = (seed: number): Random => {
	let state = seed;
	return () => {
		state = (state * 1664525 + 1013904223) >>> 0;
		return state / 4294967296;
	};
};

// How far grown the decorations are at x, `age` seconds after they started
// growing out from `from`.
export const growth =
	(from: number, age: number): Shown =>
	(x) =>
		Math.max(
			0,
			Math.min(1, (age * GROW_SPEED - Math.abs(x - from)) / GROW_SPREAD),
		);

// What a slam at x, y does to what lies on a surface at that height `age`
// seconds later: it hops, more the nearer it is.
export const hop = (
	impacts: readonly { x: number; y: number; age: number }[],
	x: number,
	y: number,
) => {
	let most = 0;
	for (const impact of impacts) {
		if (Math.abs(impact.y - y) > 1) continue;
		const distance = Math.abs(x - impact.x);
		const near = Math.max(0, 1 - distance / 40);
		const bounce =
			Math.max(0, Math.sin(impact.age * 12 - distance * 0.15)) *
			Math.exp(-impact.age * 4);
		most = Math.max(most, near * bounce * 5);
	}
	return Math.round(most);
};

type Surface = {
	put: Put;
	x1: number;
	x2: number;
	y: number;
	// The panel's own, so its decorations are the same every frame.
	seed: number;
	t: number;
	shown: Shown;
	// The glow's colour, for what glows.
	tone: string;
};

const grown = (s: Surface, x: number, h: number) => Math.round(h * s.shown(x));

// The random numbers of what is at x, the same whatever else has grown.
const at = (s: Surface, x: number) => seeded(s.seed * 7919 + x * 104729);

// Along the panel from `start`, a decoration every `gap` or so, each given
// its x, a roll for what it is and its own random numbers.
const along = (
	s: Surface,
	start: number,
	gap: number,
	draw: (x: number, kind: number, random: Random) => void,
) => {
	const layout = seeded(s.seed);
	let x = s.x1 + start * (1 + layout());
	while (x < s.x2 - DECOR_INSET) {
		const kind = layout();
		const ix = Math.round(x);
		if (s.shown(ix) > 0) draw(ix, kind, at(s, ix));
		x += gap * (1 + layout() * 1.5);
	}
};

const drop = (s: Surface) => {
	const { put, y } = s;
	for (let x = Math.ceil(s.x1); x < s.x2; x++) {
		if (s.shown(x) <= 0) continue;
		put(x, y, GOO[3]);
		put(x, y + 1, GOO[1]);
	}
	along(s, 3, 6, (x, kind, random) => {
		if (kind < 0.45) {
			// A drip that grows, lets go and starts again: a neck that
			// thickens into a round bulb at its end.
			const period = 3 + random() * 4;
			const most = 3 + Math.floor(random() * 6);
			const q = ((s.t + random() * 10) % period) / period;
			const length = grown(s, x, Math.floor(most * Math.min(1, q * 1.3)));
			put(x + 1, y + 2, GOO[2]);
			for (let k = 0; k < length; k++) put(x, y + 2 + k, GOO[2]);
			if (length > 1) {
				put(x, y + length, GOO[4]);
				put(x, y + 1 + length, GOO[3]);
				put(x + 1, y + 1 + length, GOO[2]);
				put(x, y + 2 + length, GOO[1]);
				put(x + 1, y + 2 + length, GOO[0]);
			}
			if (q > 0.85) put(x, y + 3 + most + Math.round((q - 0.85) * 60), GOO[3]);
		} else if (kind < 0.75) {
			// A blob of goo.
			const w = 2 + Math.floor(random() * 3);
			for (let k = -w; k <= w; k++)
				if (s.shown(x + k) > 0.5)
					put(x + k, y - 1, Math.abs(k) === w ? GOO[2] : GOO[3]);
			if (s.shown(x) > 0.5) put(x - 1, y - 2, GOO[4]);
		} else if (kind < 0.88) {
			// A glowing bubble, rising and popping.
			const q = (s.t * 0.4 + random()) % 1;
			if (s.shown(x) > 0.8)
				put(x, y - 1 - Math.floor(q * 4), q > 0.9 ? GOO[4] : s.tone);
		}
	});
};

const dino = (s: Surface) => {
	const { put, y } = s;
	for (let x = Math.ceil(s.x1); x < s.x2; x++) {
		if (s.shown(x) <= 0) continue;
		put(x, y, LEAF[1]);
		if (at(s, x)() < 0.5) put(x, y + 1, LEAF[0]);
	}
	along(s, 2, 3, (x, kind, random) => {
		const sway = Math.round(Math.sin(s.t * 1.6 + x * 0.3) * 0.6);
		if (kind < 0.45) {
			// A tuft of grass.
			const blades = 2 + Math.floor(random() * 3);
			for (let b = 0; b < blades; b++) {
				const h = grown(s, x, 1 + Math.floor(random() * 3));
				for (let k = 1; k <= h; k++)
					put(x + b + (k === h ? sway : 0), y - k, k === h ? LEAF[4] : LEAF[2]);
			}
		} else if (kind < 0.6) {
			// A fern.
			const h = grown(s, x, 5);
			for (let k = 1; k <= h; k++) {
				put(x + (k > 3 ? sway : 0), y - k, LEAF[3]);
				if (k % 2 === 0) {
					const reach = k > 2 ? 1 : 0;
					put(x - 1 - reach, y - k + 1, LEAF[2]);
					put(x + 1 + reach, y - k + 1, LEAF[2]);
				}
			}
		} else if (kind < 0.7) {
			// A bone.
			if (s.shown(x) <= 0.6) return;
			for (let k = 0; k < 4; k++) put(x + k, y - 1, BONE[1]);
			for (const end of [-1, 4]) {
				put(x + end, y - 1, BONE[2]);
				put(x + end, y - 2, BONE[1]);
			}
		} else if (kind < 0.8) {
			// A mushroom.
			if (s.shown(x) <= 0.6) return;
			put(x, y - 1, BONE[2]);
			for (const k of [-1, 0, 1]) put(x + k, y - 2, CAP[0]);
			put(x, y - 3, CAP[1]);
			put(x - 1, y - 2, BONE[2]);
		} else {
			// Moss hanging over the edge.
			const h = grown(s, x, 1 + Math.floor(random() * 4));
			for (let k = 0; k < h; k++)
				put(x, y + 2 + k, k === h - 1 ? LEAF[2] : LEAF[1]);
		}
	});
};

const viking = (s: Surface) => {
	const { put, y } = s;
	for (let x = Math.ceil(s.x1); x < s.x2; x++) {
		if (s.shown(x) <= 0) continue;
		put(x, y, SNOW[2]);
		put(x, y + 1, SNOW[1]);
		if (at(s, x)() < 0.35) put(x, y - 1, SNOW[3]);
	}
	along(s, 3, 5, (x, kind, random) => {
		if (kind < 0.5) {
			// An icicle, now and then letting a drop go.
			const h = grown(s, x, 2 + Math.floor(random() * 5));
			for (let k = 0; k < h; k++) {
				put(x, y + 2 + k, k === 0 ? ICE[2] : k === h - 1 ? ICE[0] : ICE[1]);
				if (k < h / 3) put(x + 1, y + 2 + k, ICE[0]);
			}
			if (h > 3 && (s.t * 0.7 + x) % 3 < 0.15) put(x, y + 3 + h, ICE[2]);
		} else if (kind < 0.62) {
			// A rune stone, its rune glowing.
			if (s.shown(x) <= 0.7) return;
			for (let a = 0; a < 4; a++) {
				for (let b = 1; b <= 5; b++)
					put(x + a, y - b, a === 0 ? STONE[2] : b === 1 ? STONE[0] : STONE[1]);
				put(x + a, y - 6, SNOW[3]);
			}
			for (const [a, b] of [
				[1, 4],
				[2, 3],
				[1, 2],
				[2, 5],
			] as const)
				put(x + a, y - b, s.tone);
		} else if (kind < 0.74) {
			// A little pine, snow on its tip.
			const h = grown(s, x, 6);
			for (let k = 1; k <= h; k++) {
				const w = Math.floor((h - k) / 2);
				for (let a = -w; a <= w; a++)
					put(x + a, y - k, k % 2 === 1 ? PINE[0] : PINE[1]);
				put(x, y - k, k === h ? SNOW[3] : PINE[1]);
			}
		}
	});
};

const THEMES: Readonly<Record<FormId, (s: Surface) => void>> = {
	drop,
	dino,
	viking,
};

// Decorates a panel's top from x1 to x2 at y in the form's theme, at time t.
export const decorate = (form: FormId, surface: Surface) =>
	THEMES[form](surface);

// The viking's snow, drifting down over a window `width` by `floor`.
export const snowfall = (put: Put, width: number, floor: number, t: number) => {
	const random = seeded(7);
	for (let k = 0; k < SNOWFLAKES; k++) {
		const x = (random() * width + Math.sin(t * 0.6 + k) * 4) % width;
		const y = (random() * floor + t * (6 + random() * 6)) % floor;
		put(Math.round(x), Math.round(y), FLAKE);
	}
};
