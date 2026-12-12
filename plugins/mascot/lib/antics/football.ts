// Football: Yap leaps up and headbutts an icon off the page, lets it bounce
// on its head and drop to its feet, dribbles it along with little kicks,
// then blasts it across the window, where it flies and bounces about. GOOOAL!
// Yap knee-slides and celebrates, and the icon glides home.
import { HALF_WIDTH, NO_INPUT } from "../controller.ts";
import { between, clamp, lerp, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import { standsOn } from "../world.ts";
import {
	type Antic,
	type AnticHost,
	type AnticStart,
	type Grip,
	passed,
	type Step,
} from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { crownOf, reachFor, snatch } from "./snatch.ts";
import { type Flight, fling, fly, letGo, onScreen, showAt } from "./toys.ts";

const SAID = {
	kickoff: [
		"Pitch invasion!",
		"Your icon is the ball now.",
		"Messi who?",
		"Ball don't lie. Your commit messages do.",
		"Watch the skills, rookie.",
		"Offside? Never heard of it.",
		"Nutmeg incoming.",
		"This UI needed more football.",
	],
	goal: [
		"GET IN!",
		"Top bins!",
		"Siiiuuu!",
		"Cry about it, keeper.",
		"VAR can't save you now.",
		"Unstoppable. Unlike your flaky tests.",
		"Back of the net. Like your bugs in prod.",
		"Put it on the highlight reel!",
	],
};

// The widest thing that makes a ball.
const ICON = 10;
// The ball dropping from Yap's head to its feet.
const DROP = 0.35;
// The dribble: a tap every so often, for this long at most, at this pace,
// stopping this far from the window's side.
const TAP = 0.45;
const DRIBBLE = 2.4;
const PACE = 0.7;
const ROOM = 70;
const WIND_UP = 0.3;
// After the shot: the goal, the knee slide, the hops, and the longest it
// waits for the ball before it goes home anyway.
const GOAL = 0.45;
const SLIDE = 0.8;
const SLIDE_SPEED = 150;
const HOPS: readonly number[] = [1.45, 1.95];
const PARTY = 2.4;
const LIE = 1;
const LOOSE = 5;

const TAP_CUE: Cue = [
	tone("sine", 240, 0, 0.06, 0.1, 140),
	hiss(0, 0.03, 0.04, "lowpass", 1500),
];

const HEADBUTT: Cue = [
	tone("sine", 260, 0, 0.18, 0.18, 90),
	tone("triangle", 700, 0, 0.05, 0.06),
];

const KICK: Cue = [
	tone("sine", 150, 0, 0.18, 0.24, 45),
	hiss(0, 0.1, 0.14, "lowpass", 2500, 300),
];

// The referee's whistle, a stadium roaring and an air horn.
const ROAR: Cue = [
	tone("sine", 2900, 0, 0.35, 0.07, undefined, 0.06),
	hiss(0.05, 2.2, 0.14, "bandpass", 800, 1400),
	hiss(0.2, 1.8, 0.07, "bandpass", 2000, 2600),
	tone("pulse25", 233, 0.15, 0.9, 0.06),
	tone("pulse25", 294, 0.15, 0.9, 0.05),
	tone("pulse25", 349, 0.15, 0.9, 0.04),
];

const SLIDE_CUE: Cue = [hiss(0, 0.7, 0.07, "lowpass", 1200, 300)];

type Phase =
	| { kind: "snatch" }
	| { kind: "drop"; from: Point }
	| { kind: "dribble" }
	| { kind: "windUp" }
	| { kind: "loose"; flight: Flight; lying: number };

export const football: AnticStart = (host, grips) => {
	// Yap's head reaches up to the icon, its feet this far below it.
	const below = 1 - crownOf(host);
	const grip = reachFor(host, onScreen(grips, host.world, ICON), below);
	return grip === undefined ? undefined : play(host, grip, below);
};

const play = (host: AnticHost, grip: Grip, below: number): Antic => {
	const m = host.mover;
	const half = (grip.y2 - grip.y1) / 2;
	let phase: Phase = { kind: "snatch" };
	let t = 0;
	let putBack = false;
	// Which way Yap plays: towards the window's roomier side.
	let way: 1 | -1 = 1;
	let spin = 0;
	let slide = SLIDE_SPEED;
	// How long the ball bounced on Yap's head as it fell.
	let fell = 0;

	// On Yap's head, bouncing lower and lower.
	const onHead = (since: number): Point => {
		const bounce = 10 * Math.abs(Math.cos(since * 9)) * Math.exp(-since * 3);
		return host.place([0, crownOf(host) - half - 1 - bounce]);
	};
	const atFoot = (ahead: number): Point => [m.x + way * ahead, m.y - half];

	const tear = snatch(host, grip, { below, tug: 0, rip: HEADBUTT }, (since) => {
		fell = since;
		showAt(grip, onHead(since), 0);
	});

	const room = () => (way > 0 ? host.world.width - m.x : m.x);

	// Taps it on ahead and catches up, its offset from the foot rising after
	// each tap and falling as Yap gains on it.
	const dribble = (dt: number, before: number): Step => {
		if (t >= DRIBBLE || room() < ROOM) {
			phase = { kind: "windUp" };
			t = 0;
			return { input: NO_INPUT };
		}
		const k = t / TAP - Math.floor(t / TAP);
		if (Math.floor(t / TAP) !== Math.floor(before / TAP)) host.cue(TAP_CUE);
		spin += way * Math.abs(m.vx) * dt * 0.1;
		showAt(grip, atFoot(5 + 8 * Math.sin(Math.PI * k)), spin);
		return { input: { ...NO_INPUT, x: way }, pace: PACE };
	};

	const kick = (): Phase => {
		const from = atFoot(5);
		host.lean = 0.3 * way;
		host.cue(KICK);
		host.shake = Math.max(host.shake, 4);
		host.stretch(0.3);
		host.particles.push(...dust(host.random, from[0], m.y, 8));
		host.mess.shout("BOOM!", from[0], Math.max(4, m.y - 44));
		return {
			kind: "loose",
			flight: fling(
				grip,
				from,
				way * between(host.random, 260, 330),
				-between(host.random, 200, 260),
				way * 18,
			),
			lying: 0,
		};
	};

	const goal = () => {
		const [x, y] = host.place([0, crownOf(host)]);
		host.mess.shout("GOOOAL!", x, Math.max(4, y - 30));
		host.cue(ROAR);
		host.flash = Math.max(host.flash, 0.3);
		host.feel("happy", 4);
		host.say(SAID.goal);
		host.cue(SLIDE_CUE);
	};

	// On its knees along the ground, leaning back, slowing, as far as the
	// ground goes.
	const kneeSlide = (dt: number): Step => {
		slide = Math.max(0, slide - (SLIDE_SPEED / SLIDE) * dt);
		host.lean = -0.35 * way;
		const x = clamp(
			m.x + way * slide * dt,
			HALF_WIDTH,
			host.world.width - HALF_WIDTH,
		);
		// Where it stops, in whole pixels, it still stands.
		if (standsOn(host.world, Math.round(x), m.y, HALF_WIDTH, false)) m.x = x;
		if (host.random() < dt * 25)
			host.particles.push(...dust(host.random, m.x - way * 3, m.y, 1));
		return "carried";
	};

	const loose = (
		state: Extract<Phase, { kind: "loose" }>,
		dt: number,
		before: number,
	): Step | undefined => {
		if (fly(state.flight, dt, host.world)) host.cue(TAP_CUE);
		if (state.flight.lying) state.lying += dt;
		if ((state.lying >= LIE && t >= PARTY) || t >= LOOSE) {
			grip.putBack();
			putBack = true;
			return undefined;
		}
		if (t < GOAL) {
			host.lean = 0.3 * way * (1 - t / GOAL);
			return { input: NO_INPUT };
		}
		if (passed(before, t, GOAL)) goal();
		if (t < GOAL + SLIDE) return kneeSlide(dt);
		if (passed(before, t, GOAL + SLIDE)) letGo(host);
		const hop = HOPS.some((at) => passed(before, t, at));
		return { input: { ...NO_INPUT, jumpPressed: hop, jumpHeld: hop } };
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			switch (phase.kind) {
				case "snatch": {
					const step = tear(dt);
					if (step !== undefined) return step;
					way = m.x < host.world.width / 2 ? 1 : -1;
					m.facing = way;
					host.say(SAID.kickoff);
					phase = { kind: "drop", from: onHead(fell) };
					t = 0;
					return { input: NO_INPUT };
				}
				case "drop": {
					const k = Math.min(1, t / DROP);
					const [fx, fy] = phase.from;
					const [tx, ty] = atFoot(5);
					showAt(
						grip,
						[lerp(fx, tx, k), lerp(fy, ty, k) - Math.sin(Math.PI * k) * 6],
						0,
					);
					if (k >= 1) {
						host.cue(TAP_CUE);
						phase = { kind: "dribble" };
						t = 0;
					}
					return { input: NO_INPUT };
				}
				case "dribble":
					return dribble(dt, before);
				case "windUp":
					host.lean = -0.25 * way * Math.min(1, t / WIND_UP);
					showAt(grip, atFoot(5), spin);
					if (t < WIND_UP) return { input: NO_INPUT };
					phase = kick();
					t = 0;
					return { input: NO_INPUT };
				case "loose":
					return loose(phase, dt, before);
			}
		},
		draw() {},
		stop() {
			if (!putBack) grip.putBack();
			putBack = true;
			letGo(host);
		},
	};
};
