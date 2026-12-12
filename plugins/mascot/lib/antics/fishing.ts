// Fishing: Yap leaps onto a panel's top over an icon, pulls out a rod and
// casts, the line and its bobber flying out and down to the icon. The bobber
// bobs, then dunks: a bite! Yap yanks, tears the icon off the page and reels
// it up wriggling like a fish, holds it up and brags while a camera flashes,
// then tosses it back. It lies a moment and glides home.
import { HALF_WIDTH, NO_INPUT } from "../controller.ts";
import { between, clamp, ease, lerp, oneOf, type Point } from "../math.ts";
import { drops } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { capsule, ellipse } from "../shapes.ts";
import {
	type Antic,
	type AnticHost,
	type AnticStart,
	type Grip,
	passed,
	type Step,
} from "./antic.ts";
import { asMusic, type Cue, hiss, midi, tone } from "./cue.ts";
import { BOING, RIP, TOSS } from "./noises.ts";
import {
	type Flight,
	fling,
	fly,
	leapAt,
	leapTime,
	letGo,
	middleOf,
	onScreen,
	showAt,
} from "./toys.ts";

const SAID = {
	cast: [
		"Gone fishing. Your problem now.",
		"Shh. They can smell fear.",
		"Fishing for bugs. Plenty in here.",
		"Your page is a pond. A dirty one.",
		"Catch of the day: your UI.",
		"Patience. Unlike your CI.",
		"Here, fishy fishy.",
	],
	brag: [
		"Look at the size of this bug!",
		"A whopper! Bigger than your PR.",
		"Get a picture, quick!",
		"Biggest catch in the codebase.",
		"It was THIS big. Still is.",
		"Mounting this one on the wall.",
		"Look at it wriggle. Like you in standup.",
	],
	release: [
		"Catch and release. I'm not a monster.",
		"Throw it back, too buggy to eat.",
		"Back you go. Grow some features.",
		"Undersized. Like your test coverage.",
		"Releasing it into prod.",
		"Eh. I've caught bigger bugs in your regex.",
	],
};

// The widest thing that makes a fish.
const ICON = 10;
// Yap fishes from a panel's top this far over the icon at most, standing
// this far to its side, with room over its head.
const DEEPEST = 160;
const SHALLOWEST = 10;
const ASIDE = 26;
const HEADROOM = 34;
// The rod: its length, and how it is held, in radians forward from upright.
const ROD = 14;
const REST = 0.6;
const BACK = -0.7;
const CAST = 1.1;
const WAIT = 0.95;
const YANK = -0.35;
const PROUD = 0.4;
// Off a panel's end, the bobber floats this far over the fish.
const FLOAT = 8;
const BOBBER = 1.6;
// How long each part takes.
const SETTLE = 0.3;
const WIND_UP = 0.45;
const CASTING = 0.6;
const BITE = 0.5;
const REEL = 1.3;
const SHOW = 1.8;
const SNAP = 0.7;
const LIE = 0.8;
const LOOSE = 3;
// The fish hangs this far under the rod's tip.
const DANGLE = 4;

const CAST_CUE: Cue = [
	hiss(0, 0.3, 0.09, "bandpass", 700, 3200),
	...Array.from({ length: 8 }, (_, k) =>
		tone("pulse12", 2400, 0.05 + k * 0.03, 0.02, 0.025),
	),
];

const PLOP: Cue = [
	tone("sine", 700, 0, 0.14, 0.14, 160),
	hiss(0.02, 0.2, 0.06, "lowpass", 1500, 400),
];

const BITE_CUE: Cue = [0, 0.16, 0.32].map((at) =>
	tone("sine", 500, at, 0.1, 0.12, 180),
);

const REEL_CUE: Cue = Array.from({ length: 20 }, (_, k) =>
	tone("pulse12", 2100, k * 0.06, 0.02, 0.03),
);

const FANFARE: Cue = asMusic(
	[67, 72, 76, 79, 84].map((note, k) =>
		tone("pulse25", midi(note), k * 0.1, k === 4 ? 0.6 : 0.09, 0.07),
	),
);

const SHUTTER: Cue = [
	hiss(0, 0.03, 0.12, "highpass", 5000),
	tone("pulse12", 2600, 0.04, 0.03, 0.05),
	hiss(0.06, 0.05, 0.08, "highpass", 4000),
];

// Where Yap fishes for a grip from: its feet, which way it faces, and where
// the bobber floats: on the panel's top as on a pond, or over the fish.
type Spot = { grip: Grip; perch: Point; facing: 1 | -1; water: number };

// A spot on each panel's top over each icon, to the side Yap comes from.
const spotsFor = (host: AnticHost, grips: readonly Grip[]): Spot[] => {
	const { world, mover } = host;
	return onScreen(grips, world, ICON).flatMap((grip) => {
		const [cx] = middleOf(grip);
		const side = cx < mover.x ? -1 : 1;
		return world.platforms
			.filter(
				(panel) =>
					panel.y >= HEADROOM &&
					panel.y <= grip.y1 - SHALLOWEST &&
					panel.y >= grip.y1 - DEEPEST &&
					panel.x2 - panel.x1 >= 12,
			)
			.map((panel): Spot => {
				const x = clamp(
					clamp(Math.round(cx - side * ASIDE), panel.x1 + 5, panel.x2 - 5),
					HALF_WIDTH,
					world.width - HALF_WIDTH,
				);
				return {
					grip,
					perch: [Math.round(x), panel.y],
					facing: cx < x ? -1 : 1,
					water: cx > panel.x1 && cx < panel.x2 ? panel.y - 1 : grip.y1 - FLOAT,
				};
			});
	});
};

// The line from a to b as short pieces, sagging `sag` in the middle.
const strand = (a: Point, b: Point, sag: number): Polygon[] => {
	const at = (k: number): Point => [
		lerp(a[0], b[0], k),
		lerp(a[1], b[1], k) + 4 * sag * k * (1 - k),
	];
	return Array.from({ length: 8 }, (_, i) => ({
		material: "paper",
		points: capsule(at(i / 8), at((i + 1) / 8), 0.5),
	}));
};

const bobberAt = ([x, y]: Point): Polygon[] => [
	{ material: "red", points: ellipse([x, y + 0.6], BOBBER, BOBBER * 0.7) },
	{ material: "paper", points: ellipse([x, y - 0.6], BOBBER * 0.8, 0.8) },
];

type Phase =
	| { kind: "leap"; from: Point; time: number }
	| { kind: "settle" }
	| { kind: "windUp" }
	| { kind: "cast"; from: Point }
	| { kind: "wait"; time: number }
	| { kind: "bite" }
	| { kind: "reel" }
	| { kind: "show" }
	| { kind: "loose"; flight: Flight; lying: number };

export const fishing: AnticStart = (host, grips) => {
	const { x, y } = host.mover;
	const distance = ({ perch }: Spot) =>
		Math.abs(perch[0] - x) + Math.abs(perch[1] - y);
	const near = spotsFor(host, grips)
		.sort((a, b) => distance(a) - distance(b))
		.slice(0, 5);
	return near.length === 0 ? undefined : fish(host, oneOf(host.random, near));
};

const fish = (host: AnticHost, { grip, perch, facing, water }: Spot): Antic => {
	const m = host.mover;
	const [cx, cy] = middleOf(grip);
	const half = (grip.y2 - grip.y1) / 2;
	let phase: Phase = {
		kind: "leap",
		from: [m.x, m.y],
		time: leapTime([m.x, m.y], perch),
	};
	let t = 0;
	let rod = REST;
	let held = false;
	let putBack = false;
	// Where the fish is while hooked: its middle.
	let fishAt: Point = [cx, cy];
	m.facing = perch[0] < m.x ? -1 : 1;
	host.stretch(0.3);
	host.cue(BOING);

	// The rod's tip, in form space, held at `angle`.
	const tip = (angle: number): Point => {
		const [hx, hy] = host.shape.hand;
		return [hx + Math.sin(angle) * ROD, hy - Math.cos(angle) * ROD];
	};
	const tipAt = () => host.place(tip(rod));
	const floatAt = (bob: number): Point => [cx, water + bob];
	const dangle = (): Point => {
		const [x, y] = tipAt();
		return [x, y + DANGLE + half];
	};

	// Wriggling on the hook, harder the fresher the catch.
	const wriggle = (at: Point, hard: number) => {
		fishAt = [at[0] + Math.sin(t * 17) * 2 * hard, at[1]];
		showAt(grip, fishAt, Math.sin(t * 28) * 0.6 * hard);
	};

	const steps: Record<
		Phase["kind"],
		(dt: number, before: number) => Step | undefined
	> = {
		leap: () => {
			if (phase.kind !== "leap") return "carried";
			[m.x, m.y] = leapAt(phase.from, perch, t / phase.time);
			m.grounded = false;
			if (t < phase.time) return "carried";
			letGo(host);
			m.facing = facing;
			held = true;
			phase = { kind: "settle" };
			t = 0;
			return { input: NO_INPUT };
		},
		settle: () => {
			if (t < SETTLE || !m.grounded) return { input: NO_INPUT };
			host.say(SAID.cast);
			phase = { kind: "windUp" };
			t = 0;
			return { input: NO_INPUT };
		},
		windUp: () => {
			rod = lerp(REST, BACK, ease(Math.min(1, t / WIND_UP)));
			if (t < WIND_UP) return { input: NO_INPUT };
			host.cue(CAST_CUE);
			host.stretch(0.15);
			phase = { kind: "cast", from: host.place(tip(CAST)) };
			t = 0;
			return { input: NO_INPUT };
		},
		cast: () => {
			rod = lerp(BACK, CAST, ease(Math.min(1, t / 0.12)));
			if (t < CASTING) return { input: NO_INPUT };
			host.cue(PLOP);
			const [x, y] = floatAt(0);
			host.particles.push(
				...drops(host.random, x, y, 4, { x: [-20, 20], y: [-60, -30] }),
			);
			phase = { kind: "wait", time: between(host.random, 1.2, 1.8) };
			t = 0;
			return { input: NO_INPUT };
		},
		wait: () => {
			rod = WAIT + Math.sin(t * 2) * 0.03;
			if (phase.kind !== "wait" || t < phase.time) return { input: NO_INPUT };
			host.cue(BITE_CUE);
			const [x, y] = host.place([0, -40]);
			host.mess.shout("BITE!", x, Math.max(4, y));
			phase = { kind: "bite" };
			t = 0;
			return { input: NO_INPUT };
		},
		bite: () => {
			// Something nibbles: the bobber dunks and the icon shivers.
			grip.move(Math.sin(t * 50) * 0.8, 0, Math.sin(t * 40) * 0.3);
			rod = WAIT + Math.sin(t * 40) * 0.06;
			if (t < BITE) return { input: NO_INPUT };
			host.cue(RIP);
			host.cue(REEL_CUE);
			host.shake = Math.max(host.shake, 2);
			host.stretch(-0.2);
			phase = { kind: "reel" };
			t = 0;
			return { input: NO_INPUT };
		},
		reel: () => {
			const k = Math.min(1, t / REEL);
			rod = lerp(YANK, PROUD, k) + Math.sin(t * 30) * 0.05;
			host.lean = -0.2 * m.facing * (1 - k);
			const end = dangle();
			const e = ease(k);
			wriggle([lerp(cx, end[0], e), lerp(cy, end[1], e)], 1);
			if (k < 1) return { input: NO_INPUT };
			host.lean = 0;
			host.say(SAID.brag);
			host.feel("happy", SHOW + 1);
			host.cue(FANFARE);
			const [x, y] = host.place([0, -40]);
			host.mess.shout("WHOPPER!", x, Math.max(4, y));
			phase = { kind: "show" };
			t = 0;
			return { input: NO_INPUT };
		},
		show: (_, before) => {
			rod = PROUD + Math.sin(t * 3) * 0.08;
			wriggle(dangle(), 0.6);
			if (passed(before, t, SNAP)) {
				host.flash = Math.max(host.flash, 0.6);
				host.cue(SHUTTER);
			}
			if (t < SHOW) return { input: NO_INPUT };
			host.say(SAID.release);
			host.cue(TOSS);
			rod = REST;
			phase = {
				kind: "loose",
				flight: fling(
					grip,
					fishAt,
					m.facing * between(host.random, 60, 100),
					-between(host.random, 120, 170),
					m.facing * 8,
				),
				lying: 0,
			};
			t = 0;
			return { input: NO_INPUT };
		},
		loose: (dt) => {
			if (phase.kind !== "loose") return undefined;
			fly(phase.flight, dt, host.world);
			if (phase.flight.lying) phase.lying += dt;
			if (phase.lying < LIE && t < LOOSE) return { input: NO_INPUT };
			grip.putBack();
			putBack = true;
			return undefined;
		},
	};

	// The line out from the rod's tip: flying out with the bobber, down to
	// the fish under it, and taut once it is hooked.
	const scenery = (): Polygon[] => {
		const from = tipAt();
		switch (phase.kind) {
			case "cast": {
				const k = ease(Math.min(1, t / CASTING));
				const to = floatAt(0);
				const bobber: Point = [
					lerp(phase.from[0], to[0], k),
					lerp(phase.from[1], to[1], k) - Math.sin(Math.PI * k) * 20,
				];
				return [...strand(from, bobber, 0), ...bobberAt(bobber)];
			}
			case "wait":
			case "bite": {
				const bob =
					phase.kind === "bite" ? 3 + Math.sin(t * 50) : Math.sin(t * 4) * 0.8;
				const bobber = floatAt(bob);
				return [
					...strand(from, bobber, 6),
					...strand(bobber, [cx, cy], 0),
					...bobberAt(bobber),
				];
			}
			case "reel":
			case "show": {
				const hook: Point = [fishAt[0], fishAt[1] - half];
				return [
					...strand(from, hook, 0),
					...bobberAt([
						lerp(from[0], hook[0], 0.6),
						lerp(from[1], hook[1], 0.6),
					]),
				];
			}
			default:
				return [];
		}
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			return steps[phase.kind](dt, before);
		},
		// The rod, a reel by the hand.
		draw(draw) {
			if (!held) return;
			const hand = host.shape.hand;
			const end = tip(rod);
			const ux = Math.sin(rod);
			const uy = -Math.cos(rod);
			const butt: Point = [hand[0] - ux * 3, hand[1] - uy * 3];
			draw.poly("wood", capsule(butt, end, 0.45), hand);
			draw.poly(
				"plastic",
				capsule(butt, [hand[0] + ux, hand[1] + uy], 0.7),
				hand,
			);
			draw.poly(
				"metal",
				ellipse([hand[0] - uy * 1.2, hand[1] + ux * 1.2], 1.1, 1.1),
				hand,
			);
		},
		scenery,
		stop() {
			if (!putBack) grip.putBack();
			putBack = true;
			letGo(host);
		},
	};
};
