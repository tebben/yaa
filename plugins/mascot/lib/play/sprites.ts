// The pixel art of what Yap plays with: the bugs, frame by frame, facing
// right, their bottom row on the ground; the trampoline; the gem; and the
// lifts' colours. A sprite's letters name colours in its palette; "." is empty.
import { item } from "../math.ts";
import type { Bug, BugKind } from "./bugs.ts";

export type Art = {
	rows: readonly string[];
	palette: Readonly<Record<string, string>>;
};

const INK = "#05060b";
const LEGS = "#6e788c";
// Bugs' eyes glow, so they read on any panel.
const EYE = "#ff5a5a";

type Palette = Readonly<Record<string, string>>;

// Each kind's colours: `a`, `b` and `c` its shell from dark to light, which
// its pieces fly off in.
const OURS = "#d04a4a";
const THEIRS = "#4a86e0";
const FLAKY_GREEN: Palette = {
	o: INK,
	a: "#1f5a2a",
	b: "#3fae4a",
	c: "#eaffea",
	l: LEGS,
};
const FLAKY_RED: Palette = {
	o: INK,
	a: "#5a1a1a",
	b: "#d04848",
	c: "#ffeaea",
	l: LEGS,
};
const HALF_PALETTES: Readonly<Record<1 | -1, Palette>> = {
	[-1]: { o: INK, a: "#6a2020", b: OURS, c: "#ffffff", l: LEGS },
	1: { o: INK, a: "#203a6a", b: THEIRS, c: "#ffffff", l: LEGS },
};
const BUG_PALETTES: Readonly<Record<BugKind, Palette>> = {
	beetle: { o: INK, a: "#4a1020", b: "#9a2438", c: "#e0566a", e: EYE, l: LEGS },
	flea: { o: INK, a: "#6a3a0c", b: "#d0801e", c: "#ffc46a", e: EYE, l: LEGS },
	fly: {
		o: INK,
		a: "#241a3d",
		b: "#4f3a8a",
		c: "#8f78d8",
		e: EYE,
		l: LEGS,
		w: "rgba(214, 236, 255, 0.7)",
	},
	leak: { o: INK, a: "#3a1a5a", b: "#8a3ad0", c: "#d6a8ff", e: EYE },
	null: {
		o: "#7a86a8",
		a: "#7a86a8",
		b: "#dfe6f5",
		c: "#ffffff",
		e: "#1a2034",
	},
	flaky: FLAKY_GREEN,
	conflict: {
		o: INK,
		a: "#6a2020",
		b: OURS,
		c: THEIRS,
		w: "#ffffff",
		d: "#c7ccd6",
		l: LEGS,
	},
	half: HALF_PALETTES[-1],
};

// A flaky test: a box with a tick or a cross, walking.
const CHECK = ["bbbbc", "bbbcb", "cbcbb", "bcbbb", "bbbbb"];
const CROSS = ["cbbbc", "bcbcb", "bbcbb", "bcbcb", "cbbbc"];
const boxed = (inside: readonly string[], legs: string) => [
	"ooooooo",
	...inside.map((row) => `o${row}o`),
	"ooooooo",
	legs,
];
// A merge conflict: ours over theirs, <<< over >>>, with the line between.
const CONFLICT = [
	"ooooooooooo",
	"obbwbbwbbwo",
	"obwbbwbbwbo",
	"obbwbbwbbwo",
	"odwdwdwdwdo",
	"ocwccwccwco",
	"occwccwccwo",
	"ocwccwccwco",
	"ooooooooooo",
];
// A half: < for ours, > for theirs.
const HALF_ROWS: Readonly<Record<1 | -1, readonly string[]>> = {
	[-1]: ["oooooo", "obbcbo", "obcbbo", "obbcbo", "oooooo"],
	1: ["oooooo", "obcbbo", "obbcbo", "obcbbo", "oooooo"],
};
// A null pointer: a ghost with a wavy hem.
const GHOST = [
	"..ooooo..",
	".obbbbbo.",
	"obbbbbbbo",
	"obebbbebo",
	"obbbbbbbo",
	"obbbbbbbo",
	"obbbbbbbo",
];
const HEMS = ["obobobobo", "o.o.o.o.o"];

// A memory leak `grown` of the way: a mound of goo, wider and taller as it
// grows, lit on top, with two eyes.
export const leakArt = (grown: number, frame: number): Art => {
	const half = 3 + Math.round(5 * grown);
	const tall = 4 + Math.round(6 * grown);
	// It wobbles, a pixel wider and lower every other frame.
	const wide = half + 0.5 + (frame % 2) * 0.6;
	const rows = Array.from({ length: tall }, (_, r) => {
		// From the top, as a dome: how far out this row reaches.
		const up = (tall - r - 0.5) / tall;
		const reach = wide * Math.sqrt(Math.max(0, 1 - up * up));
		return Array.from({ length: half * 2 + 1 }, (_, k) => {
			const dx = Math.abs(k - half);
			if (dx > reach) return ".";
			if (dx > reach - 1 || r === 0) return "o";
			if (
				r === Math.round(tall * 0.4) &&
				dx === Math.max(1, Math.round(half / 3))
			)
				return "e";
			return r < tall * 0.3 ? "c" : r < tall * 0.7 ? "b" : "a";
		}).join("");
	});
	return { rows, palette: BUG_PALETTES.leak };
};

// How a bug looks this frame.
export const artOf = (bug: Bug, frame: number): Art => {
	const legs = frame % 2 === 0 ? ".l.l.l." : "l.l.l.l";
	switch (bug.kind) {
		case "leak":
			return leakArt(bug.grown, frame);
		case "null":
			return {
				rows: [...GHOST, item(HEMS, frame)],
				palette: BUG_PALETTES.null,
			};
		case "flaky":
			return {
				rows: boxed(bug.red ? CROSS : CHECK, legs),
				palette: bug.red ? FLAKY_RED : FLAKY_GREEN,
			};
		case "conflict":
			return {
				rows: [...CONFLICT, frame % 2 === 0 ? ".l.l...l.l." : "l.l.....l.l"],
				palette: BUG_PALETTES.conflict,
			};
		case "half":
			return {
				rows: [...HALF_ROWS[bug.side], frame % 2 === 0 ? ".l..l." : "l..l.."],
				palette: HALF_PALETTES[bug.side],
			};
		default:
			return bugArt(bug.kind, frame);
	}
};

// Each kind's frames: walking, hopping or flapping.
type Insect = "beetle" | "flea" | "fly";
const BUG_FRAMES: Readonly<Record<Insect, readonly (readonly string[])[]>> = {
	beetle: [
		["..ooooo..", ".obcccboo", ".obbbbboe", ".oaaaaaoo", "..l.l.l.."],
		["..ooooo..", ".obcccboo", ".obbbbboe", ".oaaaaaoo", ".l.l.l..."],
	],
	flea: [
		// Standing, and in the air with its legs out behind.
		["...ooo.", "..obcbo", ".obbboe", "loaaao.", "l.l.l.."],
		["...ooo.", "..obcbo", ".obbboe", "loaaao.", "l......"],
	],
	fly: [
		[".ww.ww.", ".wwoww.", "..obco.", ".obbboe", "..oaao."],
		[".......", "..ooo..", "wwobcww", ".obbboe", "..oaao."],
	],
};

// What a squashed bug leaves for a moment.
const SQUASHED = ["obbbbbbo", "aaaaaaaa"];

const bugArt = (kind: Insect, frame: number): Art => ({
	rows: item(BUG_FRAMES[kind], frame),
	palette: BUG_PALETTES[kind],
});

export const squashedArt = (kind: BugKind): Art => ({
	rows: SQUASHED,
	palette: BUG_PALETTES[kind],
});

const SPRING_PALETTE = {
	o: INK,
	m: "#e05a4a",
	n: "#f6d6a0",
	s: "#aab4cc",
	f: "#5a6580",
	// A bounce it has left, and one it has used.
	g: "#ffd76a",
	d: "#2a2f3d",
} as const;

const MAT = `o${"mmnn".repeat(4).slice(0, 15)}o`;
const LEGS_ROW = `.s${".".repeat(13)}s.`;
const FEET = `ff${".".repeat(13)}ff`;

// The trampoline at rest, or pressed down as it throws Yap, with a light on
// its frame for each bounce it has left.
export const springArt = (pressed: boolean, left: number): Art => {
	const light = (k: number) => (k < left ? "g" : "d");
	const frame = `offf${light(0)}fff${light(1)}fff${light(2)}fffo`;
	return {
		rows: pressed
			? [MAT, frame, LEGS_ROW, FEET]
			: [MAT, frame, LEGS_ROW, LEGS_ROW, LEGS_ROW, LEGS_ROW, FEET],
		palette: SPRING_PALETTE,
	};
};

// A gem: a cut green stone with a light facet, as the games' gems; with
// `glint`, a spark on its top.
export const gemArt = (glint: boolean): Art => ({
	rows: [
		glint ? "..w.." : "..o..",
		".obo.",
		"obcbo",
		"obbao",
		".oao.",
		"..o..",
	],
	palette: {
		o: "#1d4a24",
		a: "#3f8a36",
		b: "#70bf56",
		c: "#d8f5c0",
		w: "#ffffff",
	},
});

// The colours flung about: a bug's shell as it breaks, a gem's sparkle, a
// trampoline's springs and the confetti of a combo.
export const shellOf = (kind: BugKind): readonly string[] => {
	const { a, b, c } = BUG_PALETTES[kind];
	return [a, b, c].filter((colour) => colour !== undefined);
};
export const SPARKLE = ["#70bf56", "#d8f5c0", "#ffffff"] as const;
export const SPRING_BITS = [
	SPRING_PALETTE.m,
	SPRING_PALETTE.n,
	SPRING_PALETTE.g,
];
export const CONFETTI = [
	"#ffd76a",
	"#ff6a8a",
	"#6ad7ff",
	"#8aff8a",
	"#c38aff",
	"#ffffff",
] as const;
// How a bug looks the moment it is hit: all white.
export const flashed = (art: Art): Art => ({
	rows: art.rows,
	palette: Object.fromEntries(
		Object.keys(art.palette).map((key) => [key, "#ffffff"]),
	),
});

// The rim drawn around a bug or a gem, so it shows on any panel or ground.
export const RIM = "rgba(255, 240, 220, 0.6)";
// What dims the window behind the game over.
export const DIM = "rgba(5, 6, 10, 0.55)";
// The points a bug or a gem scores, rising over it.
export const POINTS = "#ffd76a";

// The lift's platform, light on top, and its track.
export const LIFT = {
	top: "#dbe2ef",
	middle: "#8892ac",
	bottom: "#414b63",
	track: "rgba(136, 146, 172, 0.45)",
} as const;
