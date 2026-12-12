// Pizza: a pizza box flies in from off the window and lands at Yap's feet.
// Yap flips the lid open and wolfs down three slices in big bites, cheese
// stretching from its mouth, burps, throws the last crust over its
// shoulder and kicks the greasy box away, where it lies as litter.
import { NO_INPUT } from "../controller.ts";
import { LINES } from "../lines.ts";
import { between, clamp, ease, lerp, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { box, capsule, ellipse } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { drawParts, fixed, hold, type Part, type Thing } from "./items.ts";
import { MUNCH, TOSS } from "./noises.ts";

const SAID = {
	delivery: [
		"Pizza's here!",
		"I ordered on your card.",
		"Delivery for me. Tip's on you.",
		"Lunch break. Forever.",
		"Extra cheese. Extra grease.",
		"The only thing I deploy on Fridays.",
	],
	eating: [
		"Pineapple belongs on pizza. Fight me.",
		"Grease on your keyboard. You're welcome.",
		"Nom nom nom.",
		"Best commit all day.",
		"Pizza-driven development.",
		"Don't wait up, I'm eating.",
		"No, you can't have a slice.",
		"Carbs are a dependency.",
	],
	burp: [
		"Pepperoni-flavoured burp.",
		"Excuse me. No I'm not.",
		"Compliments to the chef.",
		"Ten out of ten. Would burp again.",
		"That was a whole microservice.",
	],
};

// The box, flat, as it lies or flies: cardboard with a red logo stripe.
const BOX_PARTS: readonly Part[] = [
	{ material: "paper", points: box(-7, -1.4, 7, 1.4) },
	{ material: "red", points: box(-3, -1.4, 3, -0.7) },
];
// Thrown away, it has seen some grease.
const GREASY_BOX = fixed([
	...BOX_PARTS,
	{ material: "orange", points: box(1.5, -0.4, 4.5, 0.6) },
	{ material: "orange", points: box(-5, 0, -3.5, 1) },
]);

// A slice, its tip towards the mouth and its crust away, `left` of it
// uneaten; the crust stays.
const SLICE: Thing = {
	parts: (left) => {
		const tip = lerp(2, -3.5, left);
		const width = lerp(0.4, 1.6, left);
		const parts: Part[] = [
			{
				material: "yellow",
				points: [
					[tip, 0],
					[2, -width],
					[2, width],
				],
			},
			{ material: "bread", points: box(2, -1.8, 3.3, 1.8) },
		];
		if (left > 0.6)
			parts.push({ material: "red", points: ellipse([-1.2, 0.1], 0.6, 0.6) });
		if (left > 0.25)
			parts.push({ material: "red", points: ellipse([0.8, -0.4], 0.6, 0.6) });
		return parts;
	},
};

const CRUST = fixed([{ material: "bread", points: box(-0.6, -1.8, 0.6, 1.8) }]);

const THUD: Cue = [
	tone("sine", 150, 0, 0.2, 0.18, 60),
	hiss(0, 0.12, 0.08, "lowpass", 800, 200),
];

const FLAP: Cue = [hiss(0, 0.16, 0.06, "bandpass", 900, 400)];

// A long, loud, rattling burp.
const BIG_BURP: Cue = [
	tone("pulse", 115, 0, 1.1, 0.16, 62, 0.14),
	tone("pulse25", 230, 0, 0.9, 0.04, 120, 0.1),
	hiss(0, 0.9, 0.07, "lowpass", 600, 180),
];

// The box flying in, and where it sits by Yap's feet in form space.
const FLY = 0.8;
const ON_GROUND: Point = [13, -1.5];
const OPEN = [1.1, 1.45] as const;
const LID_OPEN = -2.1;
// Each slice: picked up, three bites, the crust after.
const SLICES = [1.8, 3.6, 5.4] as const;
const BITES = [0.5, 0.9, 1.3] as const;
const CRUST_AT = 1.55;
const AT_MOUTH = 0.3;
const BURP_AT = 7.4;
const KICK = 8.3;
const END = 9.1;
const SHOUT_RISE = 36;

export const pizza = (host: AnticHost): Antic => {
	const m = host.mover;
	// Facing the middle, with room for the box ahead.
	m.facing = m.x < host.world.width / 2 ? 1 : -1;
	// From off the window behind Yap, high up.
	const from: Point = [
		m.facing > 0 ? -12 : host.world.width + 12,
		Math.max(10, m.y - 70),
	];
	let t = 0;
	let boxed = true;
	let held: Thing | undefined;
	let left = 1;
	host.cue(TOSS);
	host.say(SAID.delivery);

	// Which slice is under way, if any, and how far into it.
	const slice = () => {
		for (const [k, at] of SLICES.entries())
			if (t >= at && t < at + CRUST_AT) return { k, s: t - at };
		return undefined;
	};
	const lift = () => {
		const now = slice();
		if (now === undefined) return 0;
		if (now.s < 0.3) return ease(now.s / 0.3);
		return BITES.some((bite) => now.s > bite - 0.15 && now.s < bite + AT_MOUTH)
			? 1
			: 0.4;
	};
	// From over the box to the mouth, the slice's tip to the lips.
	const at = (k: number): Point => {
		const [mx, my] = host.shape.mouth;
		const [bx, by] = ON_GROUND;
		return [lerp(bx, mx + 3.5, k), lerp(by - 3, my, k)];
	};
	const lid = () =>
		LID_OPEN * ease(clamp((t - OPEN[0]) / (OPEN[1] - OPEN[0]), 0, 1));
	const eaten = () => SLICES.filter((s) => t > s).length;

	const bite = () => {
		left -= 1 / BITES.length;
		host.cue(MUNCH);
		host.stretch(0.08);
		const [x, y] = host.place(host.shape.mouth);
		host.particles.push(...dust(host.random, x, y + 2, 3));
	};

	const burp = () => {
		host.cue(BIG_BURP);
		host.shake = Math.max(host.shake, 4);
		host.stretch(0.3);
		const [x, y] = host.place([0, -16]);
		host.mess.shout("BUUURP!", x, y - SHOUT_RISE);
		host.say(SAID.burp);
	};

	// Over the shoulder, without a look.
	const throwCrust = () => {
		if (held === undefined) return;
		held = undefined;
		host.mess.toss(
			CRUST,
			host.place(at(lift())),
			-m.facing * between(host.random, 80, 130),
			-between(host.random, 160, 220),
			-m.facing * 12,
		);
		host.cue(TOSS);
	};

	const kickBox = () => {
		if (!boxed) return;
		boxed = false;
		host.mess.toss(
			GREASY_BOX,
			host.place(ON_GROUND),
			m.facing * between(host.random, 60, 110),
			-between(host.random, 120, 170),
			m.facing * 5,
		);
		host.cue(TOSS);
		host.stretch(-0.15);
		host.say(LINES.litter);
	};

	// The box in the world, flying along an arc to Yap's feet.
	const flying = (): Polygon[] => {
		const k = clamp(t / FLY, 0, 1);
		const [tx, ty] = host.place(ON_GROUND);
		const x = lerp(from[0], tx, k);
		const y = lerp(from[1], ty, k) - Math.sin(k * Math.PI) * 30;
		const turn = (1 - k) * 6 * m.facing;
		const c = Math.cos(turn);
		const s = Math.sin(turn);
		return BOX_PARTS.map(({ material, points }) => ({
			material,
			points: points.map(
				([px, py]): Point => [x + px * c - py * s, y + px * s + py * c],
			),
		}));
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			if (crossed(FLY)) {
				host.cue(THUD);
				host.shake = Math.max(host.shake, 1.5);
				const [x, y] = host.place(ON_GROUND);
				host.particles.push(...dust(host.random, x, y + 1.5, 6));
				host.feel("happy", 8);
			}
			if (crossed(OPEN[0])) host.cue(FLAP);
			for (const [k, start] of SLICES.entries()) {
				if (crossed(start)) {
					held = SLICE;
					left = 1;
				}
				for (const b of BITES) if (crossed(start + b)) bite();
				if (crossed(start + CRUST_AT)) {
					if (k < SLICES.length - 1) {
						// Crust and all.
						held = undefined;
						host.cue(MUNCH);
					} else throwCrust();
				}
			}
			if (crossed(SLICES[1] + 0.2)) host.say(SAID.eating);
			if (crossed(BURP_AT)) burp();
			if (crossed(KICK)) kickBox();
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (boxed && t >= FLY) {
				const [bx, by] = ON_GROUND;
				// The pizza left in the box, a slice shorter for each eaten.
				const rest = 6 * (1 - eaten() / SLICES.length);
				drawParts(draw, BOX_PARTS, ON_GROUND, 0);
				if (rest > 0) {
					draw.poly(
						"yellow",
						box(bx - 6, by - 2.2, bx - 6 + rest * 2, by - 1.4),
						ON_GROUND,
					);
					draw.poly(
						"red",
						box(bx - 4.5, by - 2.4, bx - 3.5, by - 1.6),
						ON_GROUND,
					);
				}
				// Hinged at the back, flipping up and over.
				const hinge: Point = [bx - 7, by - 1.4];
				draw.rotated(hinge, lid(), () =>
					draw.poly(
						"paper",
						box(hinge[0], hinge[1] - 0.8, hinge[0] + 14, hinge[1]),
						hinge,
					),
				);
			}
			if (held === undefined) return;
			const k = lift();
			hold(draw, held, at(k), 0, left);
			// Cheese stretching from the mouth as the slice comes away.
			const now = slice();
			if (
				now !== undefined &&
				BITES.some(
					(b) => now.s > b + AT_MOUTH - 0.05 && now.s < b + AT_MOUTH + 0.25,
				)
			) {
				const [cx, cy] = at(k);
				const tip: Point = [cx + lerp(2, -3.5, left), cy];
				draw.poly(
					"yellow",
					capsule(host.shape.mouth, tip, 0.5),
					host.shape.mouth,
				);
			}
		},
		scenery() {
			return t < FLY ? flying() : [];
		},
		stop() {
			if (held !== undefined) {
				host.mess.toss(held, host.place(at(lift())), 0, -40, 6, left);
				held = undefined;
			}
			if (boxed && t >= FLY) {
				boxed = false;
				host.mess.toss(GREASY_BOX, host.place(ON_GROUND), 0, -40, 0);
			}
		},
	};
};
