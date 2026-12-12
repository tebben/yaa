// A wrecking ball: Yap leaps off the top of the window, turns into one and
// swings back in on a chain from above, in big arcs over the window, the
// chain letting out a little each swing, knocking every icon and label it
// passes crooked with a clang. Then the chain lets go, and Yap drops to the
// floor, turns back and sits there dazed while the page puts itself right.
import { NO_INPUT } from "../controller.ts";
import type { Form } from "../forms.ts";
import { clamp, ease, lerp, oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { box, capsule, ellipse, outline } from "../shapes.ts";
import { surfaceBelow } from "../world.ts";
import type { AnticStart, Grip, Step } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { BOING } from "./noises.ts";
import { letGo } from "./toys.ts";

const SAID = {
	swing: [
		"I came in like a...",
		"Refactoring, my way.",
		"Your layout was technical debt anyway.",
		"Breaking changes!",
		"Move fast and break things. Mostly things.",
		"Demolition sprint starts now.",
		"Nothing personal. It's structural.",
		"This UI needed a rewrite.",
	],
	dazed: [
		"Worth it.",
		"Ow. Totally meant that.",
		"Who moved the floor?",
		"Ship it.",
		"Works on my machine.",
		"I'll file a bug. Against the floor.",
	],
};

// The ball's radius, the height of its middle over its feet, and of the
// top of the link the chain holds.
const R = 9.5;
const CENTRE = 9.5;
const TOP = 22.5;

// A heavy iron ball with a shackle on top, scowling under steel brows, its
// teeth clenched.
export const WRECKING_BALL: Form = {
	label: "Wrecking ball",
	outline: outline(ellipse([0, -CENTRE], R, R), 1),
	face: {
		hollow: [0, -10.4, 0, 0],
		rim: false,
		eyes: [
			[-2.2, -10.4],
			[2.2, -10.4],
		],
	},
	feet: [],
	hand: [R + 1, -CENTRE],
	mouth: [0, -5.5],
	extra(draw) {
		const middle: Point = [0, -CENTRE];
		draw.poly("plastic", ellipse(middle, R - 0.6, R - 0.6), middle);
		draw.poly("metal", ellipse([-4.6, -14.2], 1.6, 1.1), middle);
		draw.poly(
			"metal",
			[
				[-4.6, -13.6],
				[-0.6, -12.4],
				[-0.6, -11.6],
				[-4.6, -12.6],
			],
			middle,
		);
		draw.poly(
			"metal",
			[
				[4.6, -13.6],
				[0.6, -12.4],
				[0.6, -11.6],
				[4.6, -12.6],
			],
			middle,
		);
		draw.poly("void", box(-3, -6.2, 3, -4.6), middle);
		for (const x of [-2, 0, 2])
			draw.poly("bone", box(x - 0.6, -6.2, x + 0.6, -5.4), middle);
		draw.poly("metal", box(-2.2, -19.6, 2.2, -18.2), [0, -19]);
		draw.poly("metal", ellipse([0, -20.6], 1.9, 1.9), [0, -19]);
		draw.poly("void", ellipse([0, -20.6], 0.9, 0.9), [0, -19]);
	},
};

const CROUCH = 0.25;
const LEAP = 0.45;
// How far over the window's top Yap waits while it changes.
const OFF = 50;
const WAIT = 0.5;
// A swing from one side to the other, and three of them.
const HALF_SWING = 1.15;
const SWINGS = 3;
const SWING_TIME = HALF_SWING * SWINGS;
// The chain's angle as it comes in, from off the window's top, and at the
// end of its last swing, where it lets go.
const FIRST = 1.5;
const LAST = 0.75;
const DAMPING = Math.log(FIRST / LAST) / SWING_TIME;
// How far the chain lets out over the swings, at most.
const LOWER = 60;
// How near the ball's edge something must be to be knocked, and how soon
// it can be knocked again.
const KNOCK = 8;
const KNOCK_AGAIN = 0.5;
const GRAVITY = 700;
const DAZE = 1.6;
const SHOUT_RISE = 34;
const SWOOPS = ["WRECK IT!", "SMASH!", "DEMOLITION!", "YEEHAW!", "TIMBER!"];
const HITS = ["CLANG!", "BONK!", "WHAM!", "KA-BLAM!"];

const CLANG: Cue = [
	tone("triangle", 620, 0, 0.5, 0.1, 600),
	tone("triangle", 1470, 0, 0.35, 0.06),
	tone("pulse12", 2210, 0, 0.12, 0.03),
	hiss(0, 0.15, 0.1, "bandpass", 2800),
];

const WHOOSH: Cue = [hiss(0, 0.6, 0.08, "bandpass", 300, 1400)];

const RATTLE: Cue = [0, 0.05, 0.1, 0.16, 0.22, 0.3].map((at, k) =>
	tone("triangle", 1700 + (k % 2) * 500, at, 0.05, 0.05),
);

const THUD: Cue = [
	tone("sine", 110, 0, 0.45, 0.25, 35),
	hiss(0, 0.4, 0.18, "lowpass", 900, 120),
	tone("triangle", 300, 0, 0.3, 0.06, 150),
];

// Links along a line, every other one turned edge on, leaving out those
// over the window's top.
const chain = (from: Point, to: Point): Polygon[] => {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const count = Math.floor(length / 3);
	const at = (d: number): Point => [
		lerp(from[0], to[0], d / length),
		lerp(from[1], to[1], d / length),
	];
	const links: Polygon[] = [];
	for (let k = 0; k < count; k++) {
		const a = at(k * 3);
		const b = at(k * 3 + 3);
		if (a[1] < -4 && b[1] < -4) continue;
		links.push(
			k % 2 === 0
				? { material: "metal", points: capsule(a, b, 0.9) }
				: { material: "plastic", points: capsule(a, b, 0.45) },
		);
	}
	return links;
};

// How far a point is from a grip's box at rest.
const distance = (grip: Grip, [x, y]: Point) =>
	Math.hypot(
		Math.max(grip.x1 - x, 0, x - grip.x2),
		Math.max(grip.y1 - y, 0, y - grip.y2),
	);

type Knock = { age: number; direction: 1 | -1 };

type Phase = "crouch" | "leap" | "wait" | "swing" | "fall" | "dazed";

export const wrecking: AnticStart = (host, grips) => {
	const m = host.mover;
	const { width, floor } = host.world;
	// It comes in from Yap's side and lets go over the other.
	const side = m.x < width / 2 ? -1 : 1;
	// The lowest the ball's middle goes on its last swing, and the chain long
	// enough to reach near the sides there, hung from over the window's top.
	const bottom = floor - 20 - R;
	const longest = Math.max((width / 2 - 24) / Math.sin(LAST), bottom + 40);
	const anchor: Point = [width / 2, bottom - longest];
	const lower = Math.min(LOWER, bottom * 0.4);
	let from: Point = [m.x, m.y];
	let phase: Phase = "crouch";
	let t = 0;
	// The chain's angle and length now, and how far it has pulled up since
	// letting go.
	let angle = side * FIRST;
	let length = longest - lower;
	let pulled = 0;
	let fall = 0;
	const knocks = new Map<Grip, Knock>();
	let previous: Point = [0, 0];

	host.stretch(0.3);

	const shout = (texts: readonly string[], [x, y]: Point) => {
		if (host.mess.shouts.length > 0) return;
		host.mess.shout(oneOf(host.random, texts), x, Math.max(4, y - SHOUT_RISE));
	};

	// The ball's middle at the end of the chain.
	const ball = (): Point => [
		anchor[0] + length * Math.sin(angle),
		anchor[1] + length * Math.cos(angle),
	];

	// Yap hung so its middle is at `middle`, turned with the chain.
	const hang = (middle: Point) => {
		host.lean = -angle;
		m.vx = 0;
		m.vy = 0;
		m.grounded = false;
		m.x = middle[0];
		m.y = middle[1] + CENTRE;
		const [x, y] = host.place([0, -CENTRE]);
		m.x += middle[0] - x;
		m.y += middle[1] - y;
	};

	const putBack = () => {
		for (const grip of knocks.keys()) grip.putBack();
		knocks.clear();
	};

	// Whatever the ball passes knocks crooked: it tilts the way the ball
	// went, sags and wobbles, and stays crooked until Yap lands.
	const knock = (dt: number, middle: Point) => {
		const direction = middle[0] >= previous[0] ? 1 : -1;
		for (const grip of grips) {
			const was = knocks.get(grip);
			if (was !== undefined && was.age < KNOCK_AGAIN) continue;
			if (distance(grip, middle) > R + KNOCK) continue;
			knocks.set(grip, { age: 0, direction });
			host.cue(CLANG);
			host.shake = Math.max(host.shake, 4);
			const x = clamp(middle[0], grip.x1, grip.x2);
			const y = clamp(middle[1], grip.y1, grip.y2);
			host.particles.push(...dust(host.random, x, y, 6));
			shout(HITS, [x, y]);
		}
		for (const [grip, k] of knocks) {
			k.age += dt;
			const s = k.age;
			grip.move(
				k.direction * (4 + 3 * Math.exp(-3 * s) * Math.sin(14 * s)),
				3 * (1 - Math.exp(-4 * s)),
				k.direction * (0.3 + 0.35 * Math.exp(-2.5 * s) * Math.cos(12 * s)),
			);
		}
	};

	const steps: Record<Phase, (dt: number) => Step | undefined> = {
		crouch: () => {
			if (t < CROUCH) return { input: NO_INPUT };
			phase = "leap";
			t = 0;
			from = [m.x, m.y];
			host.say(SAID.swing);
			host.stretch(-0.3);
			host.cue(BOING);
			host.particles.push(...dust(host.random, m.x, m.y, 6));
			return "carried";
		},
		leap: () => {
			const k = clamp(t / LEAP, 0, 1);
			m.x = from[0];
			m.y = lerp(from[1], -OFF, 1 - (1 - k) ** 2);
			m.grounded = false;
			if (k < 1) return "carried";
			host.disguise(WRECKING_BALL);
			host.feel("angry", WAIT + SWING_TIME + 1);
			phase = "wait";
			t = 0;
			return "carried";
		},
		wait: () => {
			if (t < WAIT) return "carried";
			phase = "swing";
			t = 0;
			previous = ball();
			hang(previous);
			shout(["INCOMING!"], [side < 0 ? 40 : width - 40, 20 + SHOUT_RISE]);
			return "carried";
		},
		swing: (dt) => {
			const s = Math.min(t, SWING_TIME);
			const was = angle;
			angle =
				side *
				FIRST *
				Math.exp(-DAMPING * s) *
				Math.cos((Math.PI * s) / HALF_SWING);
			length = longest - lower * (1 - ease(s / SWING_TIME));
			const middle = ball();
			hang(middle);
			knock(dt, middle);
			previous = middle;
			if (Math.sign(was) !== Math.sign(angle)) {
				host.cue(WHOOSH);
				shout(SWOOPS, middle);
			}
			if (t < SWING_TIME) return "carried";
			phase = "fall";
			t = 0;
			host.cue(RATTLE);
			shout(["UH OH!"], middle);
			return "carried";
		},
		fall: (dt) => {
			// The chain pulls up and away, the ball drops, turning upright and
			// drifting inside the window if it hung outside.
			pulled += dt * 500;
			fall += GRAVITY * dt;
			const top = Math.round(m.y);
			m.y += fall * dt;
			m.x = lerp(m.x, clamp(m.x, R + 2, width - R - 2), Math.min(1, dt * 6));
			host.lean *= Math.exp(-6 * dt);
			knock(dt, host.place([0, -CENTRE]));
			const surface = surfaceBelow(host.world, m.x, top);
			if (m.y < surface) return "carried";
			letGo(host);
			m.y = surface;
			m.grounded = true;
			host.disguise(undefined);
			host.cue(THUD);
			host.shake = Math.max(host.shake, 7);
			host.particles.push(...dust(host.random, m.x, m.y, 14));
			host.feel("dizzy", DAZE + 0.5);
			host.say(SAID.dazed);
			shout(["THUD!"], host.place([0, -20]));
			putBack();
			phase = "dazed";
			t = 0;
			return { input: NO_INPUT };
		},
		dazed: () => (t < DAZE ? { input: NO_INPUT } : undefined),
	};

	return {
		update(dt) {
			t += dt;
			return steps[phase](dt);
		},
		draw() {},
		scenery() {
			if (phase !== "swing" && phase !== "fall") return [];
			const reach = length - (TOP - CENTRE) - pulled;
			if (reach <= 0) return [];
			const end: Point = [
				anchor[0] + reach * Math.sin(angle),
				anchor[1] + reach * Math.cos(angle),
			];
			return chain(anchor, end);
		},
		stop() {
			putBack();
			host.lean = 0;
			if (phase === "dazed" || phase === "crouch") return;
			// Cut short in the air: back to Yap's own feet, falling from inside
			// the window.
			m.y = clamp(m.y, 0, floor);
			letGo(host);
		},
	};
};
