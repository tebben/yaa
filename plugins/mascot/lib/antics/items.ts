// What Yap holds and drops in its antics, as parts about the thing's middle,
// upright, its front towards +x: drawn in Yap's hand or mouth while held, and
// in the world as litter once thrown.
import type { Draw, Material } from "../forms.ts";
import { lerp, type Point } from "../math.ts";
import { box, ellipse } from "../shapes.ts";

export type Thing =
	| "can"
	| "crushedCan"
	| "unlit"
	| "cigarette"
	| "butt"
	| "lighter"
	| "sandwich"
	| "bite"
	| "chocolate"
	| "wrapper";

export type Part = { material: Material; points: readonly Point[] };

const CIGARETTE_END = 5.3;

// Where a lit cigarette's ember starts, `left` of it unburnt.
export const emberAt = (left: number) => lerp(1.2, CIGARETTE_END - 0.9, left);

// The thing's parts, `left` of it uneaten or unburnt.
export const parts = (thing: Thing, left = 1): Part[] => {
	switch (thing) {
		case "can":
			return [
				{ material: "can", points: box(-2, -3, 2, 3.4) },
				{ material: "metal", points: box(-2, -3.8, 2, -2.8) },
				{ material: "bronze", points: box(-2, -0.8, 2, 0.8) },
			];
		case "crushedCan":
			return [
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
			];
		case "unlit":
			return [
				{ material: "bronze", points: box(-0.2, -0.6, 1.2, 0.6) },
				{ material: "paper", points: box(1.2, -0.6, CIGARETTE_END, 0.6) },
			];
		case "cigarette": {
			// Lit at its front end, burning down towards the filter.
			const end = emberAt(left);
			return [
				{ material: "bronze", points: box(-0.2, -0.6, 1.2, 0.6) },
				{ material: "paper", points: box(1.2, -0.6, end, 0.6) },
				{ material: "tip", points: box(end, -0.6, end + 0.9, 0.6) },
			];
		}
		case "butt":
			return [
				{ material: "bronze", points: box(-1, -0.6, 0.4, 0.6) },
				{ material: "paper", points: box(0.4, -0.6, 1.2, 0.6) },
			];
		case "lighter":
			return [{ material: "wrapper", points: box(-0.9, -1.2, 0.9, 1.6) }];
		case "sandwich": {
			const front = lerp(-1.6, 3.2, left);
			return [
				{ material: "bread", points: box(-3.2, 0.2, front, 1.6) },
				{ material: "leaf", points: box(-3.5, -0.6, front + 0.3, 0.4) },
				{ material: "bread", points: box(-3.2, -2, front, -0.6) },
			];
		}
		case "bite":
			return [
				{ material: "bread", points: ellipse([0, 0], 1.4, 1) },
				{ material: "leaf", points: box(-0.6, -0.3, 0.7, 0.4) },
			];
		case "chocolate": {
			// The wrapper stays; the bar sticks out of its front and is eaten.
			const front = lerp(1.4, 4.2, left);
			return [
				{ material: "wood", points: box(0.6, -1, front, 1) },
				{ material: "wrapper", points: box(-3.6, -1.2, 1.4, 1.2) },
				{ material: "paper", points: box(1, -1.2, 1.4, 1.2) },
			];
		}
		case "wrapper":
			return [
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
			];
	}
};

// Draws the thing held with its middle at `at`, turned by `angle`.
export const hold = (
	draw: Draw,
	thing: Thing,
	at: Point,
	angle: number,
	left = 1,
) =>
	draw.rotated(at, angle, () => {
		for (const part of parts(thing, left)) {
			draw.poly(
				part.material,
				part.points.map(([x, y]): Point => [x + at[0], y + at[1]]),
				at,
			);
		}
	});
