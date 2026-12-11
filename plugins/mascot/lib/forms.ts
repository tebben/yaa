// What Yap can turn into. Each form is an outline with the same number of
// points, so one flows into the next, plus a face and the parts drawn over
// the body. Coordinates are art pixels in form space: feet at y 0, facing +x.
import type { Point } from "./math.ts";
import { box, capsule, ellipse, outline, spiky } from "./shapes.ts";

// What a part is made of, which says how it is shaded.
export type Material =
	| "goo"
	| "limb"
	| "rim"
	| "shine"
	| "void"
	| "metal"
	| "bronze"
	| "bronzeHi"
	| "bone"
	| "beard"
	| "beardHi"
	| "wood"
	| "eye"
	| "eyeHi"
	| "band"
	| "tip";

// What a form's extra parts are drawn with. `anchor` is the point of the body
// whose wobble the part rides.
export type Draw = {
	poly(material: Material, points: readonly Point[], anchor?: Point): void;
	rotated(pivot: Point, angle: number, draw: () => void): void;
};

export type Form = {
	label: string;
	outline: readonly Point[];
	// The dark hollow the eyes sit in, as centre and radii; zero radii for none.
	face: {
		hollow: readonly [number, number, number, number];
		rim: boolean;
		eyes: readonly Point[];
	};
	shine?: readonly [Point, Point];
	// A glowing band across the body, as a scarf.
	band?: readonly Point[];
	feet: readonly number[];
	// The back arm and the front arm; either may be missing.
	arms?: readonly [Point | undefined, Point | undefined];
	// Walking slower, as a heavy form does.
	pace?: number;
	// `swing` is how far a held weapon swings, after a transformation.
	extra?(draw: Draw, swing: number): void;
};

const ell = (
	draw: Draw,
	material: Material,
	centre: Point,
	rx: number,
	ry: number,
	anchor: Point = centre,
) => draw.poly(material, ellipse(centre, rx, ry), anchor);

const cap = (
	draw: Draw,
	material: Material,
	a: Point,
	b: Point,
	r: number,
	anchor: Point = a,
) => draw.poly(material, capsule(a, b, r), anchor);

// The base character: a goo droplet with a curl whose tip glows in Yap's mood.
const drop: Form = {
	label: "Drop",
	outline: outline([
		[0, -2],
		[4, -2],
		[6, -3.6],
		[6.8, -6.4],
		[6.4, -9.4],
		[5, -12],
		[3, -14.4],
		[1.4, -16.6],
		[1.2, -18.4],
		[2.4, -19.6],
		[3.6, -19.2],
		[3.2, -20.6],
		[1.6, -20.8],
		[0, -19.4],
		[-0.6, -17],
		[-2.6, -14.2],
		[-4.8, -11.6],
		[-6.2, -9],
		[-6.8, -6.4],
		[-6, -3.6],
		[-4, -2],
	]),
	face: {
		hollow: [2.6, -8.4, 0, 0],
		rim: false,
		eyes: [
			[0.6, -8.6],
			[4.6, -8.6],
		],
	},
	shine: [
		[-4.6, -9.6],
		[-3.4, -11.8],
	],
	feet: [-2.4, 2.4],
	arms: [
		[-5.6, -5.4],
		[5.4, -5.4],
	],
	extra(draw) {
		// The tip glows brighter than anything else on Yap, so it reads as a
		// light.
		ell(draw, "tip", [2.5, -20.4], 1.6, 1.6, [2.4, -19]);
		draw.poly(
			"void",
			[
				[2, -6],
				[3.4, -6],
				[2.7, -5.2],
			],
			[2.6, -6],
		);
	},
};

const dino: Form = {
	label: "Dino",
	outline: outline(
		[
			[0, -2.6],
			[3.6, -2.6],
			[6.6, -4.5],
			[7.6, -8],
			[7.8, -10.2],
			[8.6, -11],
			[12, -10.8],
			[14.4, -12],
			[14.6, -13.8],
			[12.6, -15],
			[8.6, -15],
			[5.8, -13],
			...spiky(
				[
					[4.6, -12.6],
					[0, -11.6],
					[-5, -9.4],
					[-9.5, -6.6],
					[-14.5, -3.6],
				],
				5,
				2.6,
			),
			[-11, -4.4],
			[-6.5, -4.2],
			[-3.4, -2.6],
		],
		1,
	),
	face: { hollow: [11.4, -13.2, 2.2, 1.7], rim: false, eyes: [[11.4, -13.4]] },
	shine: [
		[8.4, -14.2],
		[10.6, -14.4],
	],
	band: [
		[5.2, -13.2],
		[8.4, -10.6],
		[7.4, -9.2],
		[4.2, -11.8],
	],
	feet: [-3.2, 3],
	pace: 0.85,
	extra(draw) {
		draw.poly(
			"rim",
			[
				[-3, -3.1],
				[3.4, -3.1],
				[6.2, -4.8],
				[7.2, -8],
				[7.3, -10],
				[6.3, -9.7],
				[5.5, -7.2],
				[3.6, -5.3],
				[-2, -4.7],
			],
			[3, -5],
		);
		draw.poly(
			"bone",
			[
				[12.4, -10.9],
				[13, -9.7],
				[13.5, -10.9],
			],
			[12, -12],
		);
		draw.poly(
			"bone",
			[
				[10.4, -10.9],
				[10.9, -9.9],
				[11.4, -10.9],
			],
			[11, -12],
		);
		draw.poly("void", box(13.6, -13.6, 14.2, -13), [14, -13]);
		cap(draw, "limb", [6.6, -7.4], [8.4, -6.2], 0.75, [6, -8]);
	},
};

const HELMET: Point = [0.5, -14];

const viking: Form = {
	label: "Viking",
	outline: outline([
		[0, -2],
		[4.6, -2],
		[6.8, -3.4],
		[7.6, -6.5],
		[7.4, -10],
		[6.2, -12.8],
		[3.8, -14.4],
		[0, -15],
		[-3.8, -14.4],
		[-6.2, -12.8],
		[-7.4, -10],
		[-7.6, -6.5],
		[-6.8, -3.4],
		[-4.6, -2],
	]),
	face: {
		hollow: [2, -9.5, 3.8, 2.3],
		rim: true,
		eyes: [
			[0.2, -9.8],
			[3.2, -9.8],
		],
	},
	band: [
		[-7.8, -6.6],
		[-1.5, -6.8],
		[-1.5, -5.3],
		[-7.9, -5.1],
	],
	feet: [-2.6, 2.6],
	arms: [[-6.4, -6], undefined],
	extra(draw, swing) {
		draw.poly(
			"beard",
			[
				[-1.4, -7.6],
				[5.4, -7.6],
				[5, -4.4],
				[3, -2.6],
				[1.6, -3.8],
				[0, -2.8],
				[-1.2, -5],
			],
			[1.8, -6],
		);
		draw.poly("beardHi", box(0.2, -6.6, 1.4, -4.6), [1.8, -6]);
		for (const side of [-1, 1]) {
			const x = 1.2 + side * 5;
			draw.poly(
				"bone",
				[
					[x, -14],
					[x + side * 3.3, -15.4],
					[x + side * 4.6, -19.6],
					[x + side * 3, -17],
					[x + side * 0.6, -15.9],
				],
				HELMET,
			);
		}
		const dome = Array.from({ length: 13 }, (_, i): Point => {
			const angle = Math.PI + (i / 12) * Math.PI;
			return [1.2 + Math.cos(angle) * 6.2, -12.8 + Math.sin(angle) * 4.4];
		});
		draw.poly("metal", dome, HELMET);
		draw.poly("bronze", box(-5.2, -13.4, 7.6, -12), HELMET);
		for (const x of [-3.6, -0.6, 2.4, 5.4]) {
			draw.poly("bronzeHi", box(x, -13.1, x + 0.9, -12.3), HELMET);
		}
		draw.poly("metal", box(3.8, -12.4, 4.9, -9.4), HELMET);
		draw.rotated([8.4, -6], swing * -1.6, () => {
			cap(draw, "wood", [8.4, -3], [10, -15], 0.6, [8.4, -6]);
			draw.poly(
				"metal",
				[
					[9.8, -16.4],
					[13.2, -17.8],
					[14, -13.4],
					[12.8, -10.8],
					[10, -12.2],
				],
				[8.4, -6],
			);
			cap(draw, "limb", [6.6, -6.4], [9, -6.4], 0.95, [8.4, -6]);
		});
	},
};

export const FORMS = { drop, dino, viking } as const;

export type FormId = keyof typeof FORMS;

export const HOME_FORM: FormId = "drop";
