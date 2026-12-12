// What Yap holds and drops in its antics, as parts about the thing's middle,
// upright, its front towards +x: drawn in Yap's hand or mouth while held, and
// in the world as litter once thrown. Each antic defines its own things; the
// ones here are shared.
import type { Draw, Material } from "../forms.ts";
import { lerp, type Point } from "../math.ts";
import { box, ellipse } from "../shapes.ts";

export type Part = { material: Material; points: readonly Point[] };

export type Thing = {
	// The thing's parts, `left` of it uneaten or unburnt, 0 to 1.
	readonly parts: (left: number) => readonly Part[];
	// Whether it lies on its side, as a can, rather than flat.
	readonly onSide?: boolean;
};

// A thing whose parts never change.
export const fixed = (parts: readonly Part[], onSide = false): Thing => ({
	parts: () => parts,
	onSide,
});

export const CAN = fixed(
	[
		{ material: "can", points: box(-2, -3, 2, 3.4) },
		{ material: "metal", points: box(-2, -3.8, 2, -2.8) },
		{ material: "bronze", points: box(-2, -0.8, 2, 0.8) },
	],
	true,
);

export const CRUSHED_CAN = fixed(
	[
		{
			material: "can",
			points: [
				[-2.2, -1.6],
				[0, -0.9],
				[2.2, -1.8],
				[2, 2],
				[0, 1.2],
				[-2.1, 1.9],
			],
		},
		{ material: "metal", points: box(-2.2, -2.4, 2.2, -1.4) },
	],
	true,
);

const CIGARETTE_END = 5.3;

// Where a lit cigarette's ember starts, `left` of it unburnt.
export const emberAt = (left: number) => lerp(1.2, CIGARETTE_END - 0.9, left);

export const UNLIT = fixed([
	{ material: "bronze", points: box(-0.2, -0.6, 1.2, 0.6) },
	{ material: "paper", points: box(1.2, -0.6, CIGARETTE_END, 0.6) },
]);

// Lit at its front end, burning down towards the filter.
export const CIGARETTE: Thing = {
	parts: (left) => {
		const end = emberAt(left);
		return [
			{ material: "bronze", points: box(-0.2, -0.6, 1.2, 0.6) },
			{ material: "paper", points: box(1.2, -0.6, end, 0.6) },
			{ material: "tip", points: box(end, -0.6, end + 0.9, 0.6) },
		];
	},
};

export const BUTT = fixed([
	{ material: "bronze", points: box(-1, -0.6, 0.4, 0.6) },
	{ material: "paper", points: box(0.4, -0.6, 1.2, 0.6) },
]);

export const LIGHTER = fixed([
	{ material: "wrapper", points: box(-0.9, -1.2, 0.9, 1.6) },
]);

export const SANDWICH: Thing = {
	parts: (left) => {
		const front = lerp(-1.6, 3.2, left);
		return [
			{ material: "bread", points: box(-3.2, 0.2, front, 1.6) },
			{ material: "leaf", points: box(-3.5, -0.6, front + 0.3, 0.4) },
			{ material: "bread", points: box(-3.2, -2, front, -0.6) },
		];
	},
};

export const BITE = fixed([
	{ material: "bread", points: ellipse([0, 0], 1.4, 1) },
	{ material: "leaf", points: box(-0.6, -0.3, 0.7, 0.4) },
]);

// The wrapper stays; the bar sticks out of its front and is eaten.
export const CHOCOLATE: Thing = {
	parts: (left) => {
		const front = lerp(1.4, 4.2, left);
		return [
			{ material: "wood", points: box(0.6, -1, front, 1) },
			{ material: "wrapper", points: box(-3.6, -1.2, 1.4, 1.2) },
			{ material: "paper", points: box(1, -1.2, 1.4, 1.2) },
		];
	},
};

export const WRAPPER = fixed([
	{
		material: "wrapper",
		points: [
			[-1.6, -1],
			[-0.2, -1.6],
			[1.4, -1.1],
			[1.7, 0.6],
			[0.3, 1.4],
			[-1.4, 1],
		],
	},
]);

// Draws parts with their middle at `at`, turned by `angle`.
export const drawParts = (
	draw: Draw,
	parts: readonly Part[],
	at: Point,
	angle: number,
) =>
	draw.rotated(at, angle, () => {
		for (const part of parts) {
			draw.poly(
				part.material,
				part.points.map(([x, y]): Point => [x + at[0], y + at[1]]),
				at,
			);
		}
	});

// Draws the thing held with its middle at `at`, turned by `angle`.
export const hold = (
	draw: Draw,
	thing: Thing,
	at: Point,
	angle: number,
	left = 1,
) => drawParts(draw, thing.parts(left), at, angle);
