// The wall-jump tower's layout, built upward from a seed as Yap climbs:
// ledges to jump up through, some of ice; stretches with only the walls to
// climb; boost pads; thorns on the walls; and gems. World y grows downward
// from the ground at GROUND, x runs across the shaft. It gets harder higher
// up: narrower ledges, more ice, longer walls and more thorns.
import { SHAFT_W, seeded } from "./field.ts";

export const GROUND = 140;

export type Ledge = {
	kind: "ledge";
	x1: number;
	x2: number;
	y: number;
	ice: boolean;
};
// A pad that throws Yap up, or up and away from the wall it is on (`dx`).
// `cool` is the seconds before it throws again.
export type Boost = {
	kind: "boost";
	x: number;
	y: number;
	dx: -1 | 0 | 1;
	cool: number;
};
// Thorns down a wall, `side` -1 for the left, from y1 down to y2.
export type Thorns = { kind: "thorns"; side: -1 | 1; y1: number; y2: number };
export type Gem = { kind: "gem"; x: number; y: number; taken: boolean };
export type Piece = Ledge | Boost | Thorns | Gem;

// Where building has got to.
export type Builder = {
	random: () => number;
	// The world y of the next piece.
	until: number;
	// Ledges since the last stretch of bare wall.
	ledges: number;
};

export const builder = (seed: number): Builder => ({
	random: seeded(seed),
	until: GROUND - 28,
	ledges: 0,
});

// How hard the tower is `up` pixels above the ground, from 0 to 1.
export const level = (up: number) => Math.min(1, Math.max(0, up - 200) / 5000);

// A stretch of bare wall to climb with wall jumps, `length` tall from y up:
// a boost pad halfway up one wall now and then, thorns on the other higher
// up, gems up its middle, and a wide ledge to rest on at the top.
const wall = (b: Builder, y: number, hard: number): Piece[] => {
	const r = b.random;
	const length = Math.round(60 + r() * 40 * (1 + hard));
	const side = r() < 0.5 ? -1 : 1;
	const pieces: Piece[] = [];
	if (r() < 0.6) {
		pieces.push({
			kind: "boost",
			x: side < 0 ? 3 : SHAFT_W - 3,
			y: y - Math.round(length / 2),
			dx: side < 0 ? 1 : -1,
			cool: 0,
		});
	}
	if (r() < 0.2 + 0.5 * hard) {
		pieces.push({
			kind: "thorns",
			side: side < 0 ? 1 : -1,
			y1: y - length + 10,
			y2: y - Math.round(length / 3),
		});
	}
	for (let k = 1; k < 4; k++) {
		pieces.push({
			kind: "gem",
			x: SHAFT_W / 2,
			y: y - Math.round((length * k) / 4),
			taken: false,
		});
	}
	b.until -= length;
	pieces.push({
		kind: "ledge",
		x1: 30,
		x2: 90,
		y: Math.round(b.until),
		ice: false,
	});
	b.until -= 26;
	return pieces;
};

// The pieces from where building got to up to world y `top`.
export const build = (b: Builder, top: number): Piece[] => {
	const r = b.random;
	const pieces: Piece[] = [];
	while (b.until > top) {
		const y = Math.round(b.until);
		const up = GROUND - y;
		const hard = level(up);
		b.ledges++;
		if (up > 160 && b.ledges > 5 + r() * 3) {
			b.ledges = 0;
			pieces.push(...wall(b, y, hard));
			continue;
		}
		const width = Math.round(Math.max(18, 40 - 14 * hard + r() * 16));
		const x1 = Math.round(4 + r() * (SHAFT_W - width - 8));
		const ice = up > 120 && r() < 0.12 + 0.35 * hard;
		pieces.push({ kind: "ledge", x1, x2: x1 + width, y, ice });
		if (r() < 0.14) {
			pieces.push({
				kind: "boost",
				x: x1 + width / 2,
				y: y - 3,
				dx: 0,
				cool: 0,
			});
		} else if (r() < 0.55) {
			pieces.push({ kind: "gem", x: x1 + width / 2, y: y - 12, taken: false });
		}
		b.until -= 24 + r() * 12 + 6 * hard;
	}
	return pieces;
};

// The highest world y a piece reaches: once that is far below the view, the
// piece can go.
export const topOf = (piece: Piece) =>
	piece.kind === "thorns" ? piece.y1 : piece.y;
