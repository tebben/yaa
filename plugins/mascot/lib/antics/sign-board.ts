// A sign Yap holds up over its head on a stick, for the antics that wave one
// in your face: a board in a wood frame with rows of pixel text, which it can
// turn round to show its back. Drawn in form space, so it follows Yap; the
// text still reads left to right when Yap faces left, and the board stays
// inside the window.
import type { Draw, Material } from "../forms.ts";
import { clamp, ease, lerp, type Point } from "../math.ts";
import { box, capsule } from "../shapes.ts";
import type { AnticHost } from "./antic.ts";
import { type Cue, hiss } from "./cue.ts";
import { lettering, textSize } from "./lettering.ts";

export type Row = {
	readonly text: string;
	readonly size: number;
	readonly ink: Material;
};

export type Face = { readonly board: Material; readonly rows: readonly Row[] };

// Seconds the sign takes to go up or down, and to turn round.
export const RAISE = 0.3;
export const TURN = 0.35;

// The swish of the board turning round.
export const SWISH: Cue = [hiss(0, 0.18, 0.07, "bandpass", 600, 2400)];

const PAD = 3;
const GAP = 2;
// How far over the top of Yap's head the board's bottom is, held high.
const CLEAR = 5;
// How far the frame keeps from the window's edges.
const MARGIN = 2;

// How far the sign is up, 0 to 1: raised from `from` seconds, lowered from
// `to`.
export const upAt = (t: number, from: number, to: number) =>
	ease(clamp((t - from) / RAISE, 0, 1)) *
	(1 - ease(clamp((t - to) / RAISE, 0, 1)));

// How far round it has turned, 0 to 1, turning from `at` seconds.
export const turnAt = (t: number, at: number) => clamp((t - at) / TURN, 0, 1);

// The board's size, in whole even pixels so its edges sit on pixels either
// way Yap faces.
const measure = (face: Face) => {
	const sizes = face.rows.map((row) => textSize(row.text, row.size));
	const width = Math.max(...sizes.map((size) => size.width)) + 2 * PAD;
	const height =
		sizes.reduce((sum, size) => sum + size.height, 0) +
		GAP * (sizes.length - 1) +
		2 * PAD;
	return {
		width: 2 * Math.ceil(width / 2),
		height: 2 * Math.ceil(height / 2),
	};
};

// Draws the sign `up` of the way raised, 0 to 1, `turn` of the way round, 0
// to 1, its back showing past halfway. Returns the middle of the frame's top,
// for a light on it.
export const drawSign = (
	draw: Draw,
	host: AnticHost,
	front: Face,
	back: Face,
	up: number,
	turn: number,
): Point | undefined => {
	if (up <= 0) return undefined;
	const m = host.mover;
	const { hand, arms, outline } = host.shape;
	const face = turn < 0.5 ? front : back;
	const { width, height } = measure(face);
	// Thin as it turns edge on.
	const squeeze = Math.max(0.08, Math.abs(Math.cos(turn * Math.PI)));
	// Held in the back hand, raised; the front one is free to point.
	const grip: Point = [-hand[0], hand[1] - 6];
	const head = Math.min(...outline.map(([, y]) => y));
	const x = Math.round(m.x);
	const y = Math.round(m.y);
	const half = width / 2 + 1 + MARGIN;
	const cx =
		(clamp(x, half, Math.max(half, host.world.width - half)) - x) * m.facing;
	const bottom = Math.max(
		Math.round(lerp(grip[1], head - CLEAR, up)),
		MARGIN + height + 1 - y,
	);
	const top = bottom - height;
	const squeezed = (points: readonly Point[]) =>
		points.map(([px, py]): Point => [cx + (px - cx) * squeeze, py]);
	const stick: Point = [
		clamp(grip[0], cx - width / 2 + 2, cx + width / 2 - 2),
		bottom,
	];
	draw.poly("wood", capsule(grip, stick, 0.6), grip);
	const shoulder = arms?.[0];
	if (shoulder !== undefined)
		draw.poly("limb", capsule(shoulder, grip, 0.9), shoulder);
	draw.poly(
		"wood",
		squeezed(box(cx - width / 2 - 1, top - 1, cx + width / 2 + 1, bottom + 1)),
		grip,
	);
	draw.poly(
		face.board,
		squeezed(box(cx - width / 2, top, cx + width / 2, bottom)),
		grip,
	);
	let rowTop = top + PAD;
	for (const row of face.rows) {
		const size = textSize(row.text, row.size);
		// Centred so each glyph's pixels land on whole pixels.
		const at: Point = [cx + (size.width % 2) / 2, rowTop + size.height / 2];
		for (const pixel of lettering(row.text, at, row.size, m.facing))
			draw.poly(row.ink, squeezed(pixel), grip);
		rowTop += size.height + GAP;
	}
	return [cx, top - 1];
};
