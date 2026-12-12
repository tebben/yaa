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
	| "can"
	| "paper"
	| "bread"
	| "leaf"
	| "wrapper"
	| "red"
	| "orange"
	| "yellow"
	| "pink"
	| "blue"
	| "plastic"
	| "cash"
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

// What the parts drawn over the body move with: how far a held weapon
// swings after a transformation, whether the axe is out of the hand, how far
// the jaw is open, how high the arm is raised, how far tiny arms turn
// about their shoulders, and how far wheels and cranks have turned.
export type Pose = {
	swing: number;
	axeOut: boolean;
	mouth: number;
	raise: number;
	flail: number;
	roll: number;
};

// A glowing scarf: a band around the neck and the knot its tail hangs from.
export type Scarf = {
	wrap: readonly Point[];
	knot: Point;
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
	scarf?: Scarf;
	feet: readonly number[];
	// The back arm and the front arm; either may be missing.
	arms?: readonly [Point | undefined, Point | undefined];
	// Where it holds a thing out, and the front of its mouth, where it eats,
	// drinks or smokes it, clear of the eyes.
	hand: Point;
	mouth: Point;
	// Walking slower, as a heavy form does.
	pace?: number;
	extra?(draw: Draw, pose: Pose): void;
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
	hand: [7.6, -5],
	mouth: [5.6, -5.6],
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

// A tiny arm from `shoulder`, bent at the elbow, with two claws; `flail`
// turns it about the shoulder.
const tinyArm = (
	draw: Draw,
	shoulder: Point,
	flail: number,
	material: Material,
) =>
	draw.rotated(shoulder, flail, () => {
		const [x, y] = shoulder;
		cap(draw, material, [x, y], [x + 1.5, y + 1], 0.6, shoulder);
		cap(draw, material, [x + 1.5, y + 1], [x + 2.9, y + 0.3], 0.5, shoulder);
		draw.poly("bone", box(x + 3, y - 0.4, x + 3.6, y + 0.1), shoulder);
		draw.poly("bone", box(x + 3, y + 0.5, x + 3.6, y + 1), shoulder);
	});

// The dino's grin: the line of the mouth with two teeth below it.
const grin = (draw: Draw) => {
	draw.poly(
		"void",
		[
			[9, -16.2],
			[15.4, -16],
			[15.4, -15.4],
			[9.4, -15.6],
		],
		[12, -15],
	);
	for (const x of [11.2, 13.2]) {
		draw.poly(
			"bone",
			[
				[x, -15.6],
				[x + 0.5, -14.5],
				[x + 1, -15.6],
			],
			[12, -15],
		);
	}
};

// The dino's roar: the jaw drops `open` of the way and shows the teeth.
const roar = (draw: Draw, open: number) => {
	draw.poly(
		"void",
		[
			[9.2, -16.2],
			[15.4, -16.2],
			[15.4, -15.6 + 3.4 * open],
			[9.8, -14.6],
		],
		[12, -15],
	);
	draw.rotated([9.2, -15.6], open * 0.55, () => {
		draw.poly(
			"goo",
			[
				[9, -15.8],
				[15, -15.8],
				[14.6, -13.8],
				[9.6, -13.4],
			],
			[12, -15],
		);
		for (const x of [11.2, 13.2]) {
			draw.poly(
				"bone",
				[
					[x, -15.8],
					[x + 0.5, -16.8],
					[x + 1, -15.8],
				],
				[12, -15],
			);
		}
	});
};

// A small T-rex: upright, a raised tail, a big head with a toothy grin and
// tiny arms that flail.
const dino: Form = {
	label: "Dino",
	outline: outline(
		[
			[0, -2.8],
			[2.6, -3],
			[4.4, -5],
			[5.6, -7.6],
			[6.6, -10.4],
			[7.6, -12.8],
			[9, -13.4],
			[11.4, -13.4],
			[13.8, -13.8],
			[15.2, -15.2],
			[15.2, -17.6],
			[13.6, -19.6],
			[10.4, -20.4],
			[7.4, -19.8],
			[5.8, -17.8],
			[4.6, -15],
			...spiky(
				[
					[3.8, -13.8],
					[0, -12],
					[-4.4, -10.2],
					[-9, -8.2],
					[-13.6, -7],
				],
				5,
				1.8,
			),
			[-15.8, -6.4],
			[-13, -5.6],
			[-8.6, -5.2],
			[-4.4, -4.4],
			[-2, -3],
		],
		1,
	),
	face: { hollow: [10.6, -18, 1.8, 1.4], rim: false, eyes: [[10.6, -18.2]] },
	shine: [
		[7.6, -18.6],
		[8.6, -19.4],
	],
	scarf: {
		wrap: [
			[3.5, -14.7],
			[4.9, -16.5],
			[8.9, -13.3],
			[7.5, -11.5],
		],
		knot: [4.2, -15.4],
	},
	feet: [-2.4, 2.2],
	hand: [9.6, -9.4],
	mouth: [15.4, -15.6],
	pace: 0.85,
	extra(draw, pose) {
		// A paler belly.
		draw.poly(
			"rim",
			[
				[-2, -3.1],
				[2.6, -3.2],
				[4.2, -5],
				[5.4, -7.6],
				[6.4, -10.2],
				[5.4, -10],
				[4.4, -7.4],
				[3, -5],
				[-1.6, -4.2],
			],
			[3, -6],
		);
		draw.poly("void", box(13.9, -18.4, 14.5, -17.8), [14, -17]);
		if (pose.mouth > 0) roar(draw, pose.mouth);
		else grin(draw);
		tinyArm(draw, [5.3, -10.6], pose.flail * 0.8 - 0.2, "limb");
		tinyArm(draw, [6.2, -10], pose.flail, "goo");
	},
};

const HELMET: Point = [0.5, -14];

// The viking's axe, as it sits in the hand: a bearded head on a long haft.
export const AXE: readonly { material: Material; points: readonly Point[] }[] =
	[
		{ material: "wood", points: capsule([7.6, -3.6], [9.4, -17.2], 0.65) },
		{ material: "bronze", points: box(7.8, -7.2, 9.1, -5.8) },
		{
			material: "metal",
			points: [
				[9.2, -18.2],
				[11.8, -19.4],
				[13.8, -18],
				[14.3, -15],
				[13.4, -11.8],
				[11.8, -12.4],
				[11.3, -14.6],
				[9.4, -14.8],
			],
		},
	];

// Where the thrown axe turns about, and its edge, which glows in flight.
export const AXE_CENTRE: Point = [11.2, -14.6];
export const AXE_EDGE: readonly [Point, Point] = [
	[13.8, -17.8],
	[13.7, -12.4],
];

// The axe moved `at` from the hand and turned by `angle` about the grip.
export const axe = (draw: Draw, at: Point, angle: number) => {
	const grip: Point = [7.6 + at[0], -6.6 + at[1]];
	draw.rotated(grip, angle, () => {
		for (const { material, points } of AXE) {
			draw.poly(
				material,
				points.map(([x, y]): Point => [x + at[0], y + at[1]]),
				[8.4, -6],
			);
		}
	});
};

// A horn sweeping out and up from the helmet's side at `base`.
const horn = (draw: Draw, base: number, side: 1 | -1) =>
	draw.poly(
		"bone",
		[
			[base, -13.4],
			[base + side * 2.2, -14.2],
			[base + side * 3.5, -16.2],
			[base + side * 4.2, -19],
			[base + side * 4, -21.2],
			[base + side * 2.8, -19.2],
			[base + side * 1.7, -17.2],
			[base, -16],
		],
		HELMET,
	);

// Slim, with few and large parts, so it keeps its detail at four screen
// pixels to an art pixel.
const viking: Form = {
	label: "Viking",
	outline: outline([
		[0, -2],
		[4, -2],
		[5.8, -3.4],
		[6.4, -6.5],
		[6.3, -10.5],
		[5.4, -13.6],
		[3.4, -15.4],
		[0, -16],
		[-3.4, -15.4],
		[-5.4, -13.6],
		[-6.3, -10.5],
		[-6.4, -6.5],
		[-5.8, -3.4],
		[-4, -2],
	]),
	// The eyes look out of the shadow under the brim, either side of the
	// nose guard.
	face: {
		hollow: [2.6, -10.8, 4, 1.7],
		rim: true,
		eyes: [
			[0.6, -11],
			[4.6, -11],
		],
	},
	scarf: {
		wrap: [
			[-6.9, -8.3],
			[6.7, -8.3],
			[6.8, -6.1],
			[-7, -6.1],
		],
		knot: [-6.5, -7.2],
	},
	feet: [-2.4, 2.4],
	arms: [[-5.4, -6.6], undefined],
	hand: [8.6, -5.4],
	mouth: [6.4, -8.4],
	extra(draw, pose) {
		horn(draw, -4.8, -1);
		horn(draw, 6.2, 1);
		const dome = Array.from({ length: 15 }, (_, i): Point => {
			const angle = Math.PI + (i / 14) * Math.PI;
			return [0.7 + Math.cos(angle) * 6.6, -13.2 + Math.sin(angle) * 4.8];
		});
		draw.poly("metal", dome, HELMET);
		// A round bump on top, a ridge over it, a bronze brim and a nose guard.
		ell(draw, "metal", [0.7, -18.4], 2, 2, HELMET);
		draw.poly("bronze", box(0.1, -20, 1.3, -13.6), HELMET);
		draw.poly("bronze", box(-6.1, -14, 7.5, -12.5), HELMET);
		draw.poly("metal", box(2.1, -12.6, 3.1, -9.9), HELMET);
		// A full beard, a moustache over it, and one braid with a bead.
		draw.poly(
			"beard",
			[
				[-1.4, -9.2],
				[6.4, -9.2],
				[6.6, -6.6],
				[5.6, -4.2],
				[4.2, -3.2],
				[3, -4.4],
				[1.8, -3],
				[0.4, -4.2],
				[-0.8, -5.4],
				[-1.6, -7.4],
			],
			[2.6, -6],
		);
		draw.poly("beardHi", box(1.4, -8, 2.2, -5.2), [2.6, -6]);
		draw.poly(
			"wood",
			[
				[0, -9.5],
				[5.8, -9.5],
				[6.4, -8.2],
				[4.8, -8.1],
				[2.6, -8.7],
				[0.6, -8.1],
				[-0.4, -8.3],
			],
			[2.6, -8],
		);
		cap(draw, "beard", [4.2, -3.6], [4.3, -2.2], 0.7, [2.6, -4]);
		ell(draw, "bronzeHi", [4.3, -1.6], 0.8, 0.7, [2.6, -4]);
		draw.rotated([5.6, -6.8], pose.swing * -1.6 - pose.raise * 1.3, () => {
			if (!pose.axeOut) axe(draw, [0, 0], 0);
			cap(draw, "limb", [5.6, -6.8], [8, -6.8], 0.95, [7.4, -6.4]);
		});
	},
};

export const FORMS = { drop, dino, viking } as const;

export type FormId = keyof typeof FORMS;

export const HOME_FORM: FormId = "drop";
