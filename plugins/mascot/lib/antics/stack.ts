// A stack overflow: Yap rips three or four icons off the page and piles them
// into a tower beside it, climbs to the top and shows off while the tower
// sways harder and harder, until it topples, scatters them and dumps Yap with
// a huge STACK OVERFLOW!. Yap lies dazed, then everything glides back.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, oneOf, type Point, TAU } from "../math.ts";
import { dust } from "../particles.ts";
import { surfaceBelow } from "../world.ts";
import { type AnticHost, type AnticStart, type Grip, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { BOING, CLINK, RIP, SNICKER } from "./noises.ts";
import {
	byDistance,
	type Flight,
	fling,
	fly,
	leapAt,
	letGo,
	middleOf,
	onScreen,
	showAt,
} from "./toys.ts";

const SAID = {
	build: [
		"Hold on, I'm refactoring your layout.",
		"Your icons are now a data structure.",
		"Push, push, push.",
		"Building a monolith. Like your backend.",
		"This is how you scale.",
		"Architecture, baby!",
		"Vertical scaling. Trust me.",
		"Who needs a layout engine?",
	],
	top: [
		"I'm the senior now!",
		"Look how high my stack is!",
		"Top of the call stack, baby!",
		"Bow before me, peasants!",
		"Ten x developer, ten x tall!",
		"Can you even see me from down there?",
		"No recursion limit can stop me!",
	],
	wobble: [
		"Uh oh.",
		"Is it supposed to do that?",
		"Wait wait wait wait.",
		"Nobody touch anything!",
		"This is fine. This is fine.",
		"Who wrote this base case?!",
	],
	dazed: [
		"Should've used a queue.",
		"Segfault. In my face.",
		"Ow. My call stack.",
		"Maximum call stack size exceeded.",
		"I meant to do that.",
		"Core dumped. On the floor.",
		"Have you tried turning me off and on?",
		"Your icons are cursed.",
	],
};

const TOP_SHOUTS = ["LOOK AT ME!", "SO TALL!", "KING OF THE STACK!"] as const;

// How tall the tower is and how far Yap stands from it.
const FIRST = 0.3;
const RIP_EVERY = 0.55;
const TUG = 0.2;
const TO_PILE = 0.45;
const CLIMB_WAIT = 0.3;
const CLIMB = 0.55;
// The sway: how long, how far at first and how much more each second.
const SWAY = 2.8;
const SWAY_FROM = 0.04;
const SWAY_GROWTH = 1;
const WOBBLE_AT = 1.6;
const TOPPLE = 0.4;
const LIE = 2.2;
const BACK = 0.8;
// How much more each thing up the tower bends than the one below.
const BEND = 0.25;
// How far Yap lies over, dazed.
const FLAT = 1.4;
const TUMBLE = 9;

const CREAK: Cue = [tone("triangle", 150, 0, 0.32, 0.07, 115, 0.06)];

const CRASH: Cue = [
	hiss(0, 0.8, 0.24, "lowpass", 2600, 180),
	tone("sine", 110, 0, 0.5, 0.24, 38),
	tone("triangle", 1700, 0.05, 0.06, 0.06),
	tone("triangle", 2300, 0.14, 0.06, 0.05),
	tone("triangle", 1500, 0.26, 0.06, 0.05),
	tone("triangle", 2100, 0.37, 0.06, 0.04),
];

// The sad trombone, as Yap lies there.
const WAH_WAH: Cue = [
	tone("pulse25", 392, 0, 0.32, 0.08, 370),
	tone("pulse25", 370, 0.36, 0.32, 0.08, 349),
	tone("pulse25", 349, 0.72, 0.32, 0.08, 330),
	tone("pulse25", 330, 1.08, 1.1, 0.09, 311, 0.05),
];

const THUD: Cue = [
	tone("sine", 140, 0, 0.25, 0.2, 50),
	hiss(0, 0.2, 0.1, "lowpass", 900, 200),
];

type Phase = "build" | "climb" | "sway" | "topple" | "fall" | "lie" | "back";

// What it piles up: icons before labels, the nearest first.
const pickPile = (host: AnticHost, grips: readonly Grip[]) => {
	const m = host.mover;
	const near = byDistance(onScreen(grips, host.world, 60), [m.x, m.y - 10]);
	const icons = near.filter((grip) => grip.x2 - grip.x1 <= 16);
	const count = host.random() < 0.5 ? 3 : 4;
	return [...icons, ...near.filter((grip) => !icons.includes(grip))].slice(
		0,
		count,
	);
};

// A vector `length` up from a point, turned by `angle`.
const up = ([x, y]: Point, length: number, angle: number): Point => [
	x + length * Math.sin(angle),
	y - length * Math.cos(angle),
];

export const stack: AnticStart = (host, grips) => {
	const pile = pickPile(host, grips);
	if (pile.length < 3) return undefined;
	const m = host.mover;
	const world = host.world;
	const widest = Math.max(...pile.map((grip) => grip.x2 - grip.x1));
	const side = m.x < world.width / 2 ? 1 : -1;
	const baseX = clamp(
		m.x + side * (11 + widest / 2),
		widest / 2 + 2,
		world.width - widest / 2 - 2,
	);
	const base: Point = [baseX, surfaceBelow(world, baseX, m.y)];
	const builtAt = FIRST + (pile.length - 1) * RIP_EVERY + TUG + TO_PILE;
	// Toppling away from where Yap stood, so it lands clear of the tower.
	const away = side;
	let phase: Phase = "build";
	let t = 0;
	let s = 0;
	let sway = 0;
	let climbFrom: Point = [m.x, m.y];
	let flights: Flight[] = [];
	let putBack = false;
	host.say(SAID.build);
	host.feel("happy", builtAt + 1);

	// Each thing's middle and the tower's top, upright for `angle` 0 and
	// bending more the higher up when it sways.
	const tower = (angle: number) => {
		let at = base;
		const middles = pile.map((grip, k) => {
			const turn = angle * (1 + BEND * k);
			const height = grip.y2 - grip.y1;
			const middle = up(at, height / 2, turn);
			at = up(at, height, turn);
			return { middle, turn };
		});
		return { middles, top: at, turn: angle * (1 + BEND * pile.length) };
	};

	// Shows the tower at `angle`, Yap on its top if it is up there.
	const standTower = (angle: number, onTop: boolean) => {
		const { middles, top, turn } = tower(angle);
		for (const [k, grip] of pile.entries()) {
			const placed = middles[k];
			if (placed !== undefined) showAt(grip, placed.middle, placed.turn);
		}
		if (!onTop) return;
		[m.x, m.y] = top;
		m.grounded = false;
		host.lean = turn;
	};

	// Each thing torn off in turn, tugged in place, then flung onto the pile.
	const build = (before: number) => {
		const { middles } = tower(0);
		for (const [k, grip] of pile.entries()) {
			const from = FIRST + k * RIP_EVERY;
			const u = t - from;
			if (passed(before - from, u, 0)) {
				const [x] = middleOf(grip);
				m.facing = x < m.x ? -1 : 1;
				host.cue(RIP);
				host.stretch(0.18);
				host.particles.push(...dust(host.random, x, grip.y2, 4));
			}
			if (passed(before - from, u, TUG + TO_PILE)) {
				host.cue(CLINK);
				host.particles.push(...dust(host.random, base[0], base[1], 3));
			}
			const goal = middles[k]?.middle;
			if (u < 0 || goal === undefined) continue;
			if (u < TUG) {
				grip.move(Math.sin(u * 90), 0, Math.sin(u * 70) * 0.15);
				continue;
			}
			const k2 = clamp((u - TUG) / TO_PILE, 0, 1);
			const [fx, fy] = middleOf(grip);
			showAt(
				grip,
				[
					fx + (goal[0] - fx) * k2,
					fy + (goal[1] - fy) * k2 - Math.sin(k2 * Math.PI) * 30,
				],
				(1 - k2) * TAU,
			);
		}
	};

	// The tower goes over: everything flies off the way it fell, Yap too.
	const crash = (angle: number) => {
		const spin = (away * 1.3 - angle) / TOPPLE;
		const { middles, top } = tower(angle);
		flights = pile.map((grip, k) => {
			const placed = middles[k];
			const [x, y] = placed?.middle ?? middleOf(grip);
			const radius = Math.hypot(x - base[0], y - base[1]);
			return fling(
				grip,
				[x, y],
				radius * spin * Math.cos(angle) + between(host.random, -60, 120) * away,
				radius * spin * Math.sin(angle) - between(host.random, 130, 230),
				between(host.random, -12, 12),
			);
		});
		[m.x, m.y] = top;
		letGo(host, away * between(host.random, 110, 150), -120);
		host.mess.shout("STACK OVERFLOW!", m.x, Math.max(4, m.y - 50));
		host.cue(CRASH);
		host.shake = Math.max(host.shake, 6);
		host.flash = Math.max(host.flash, 0.35);
		host.feel("dizzy", 5);
		host.particles.push(...dust(host.random, base[0], base[1], 10));
	};

	const flyAll = (dt: number) => {
		for (const flight of flights)
			if (fly(flight, dt, world) && Math.abs(flight.vy) > 30) host.cue(CLINK);
	};

	const giveBack = () => {
		if (putBack) return;
		putBack = true;
		for (const grip of pile) grip.putBack();
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			s += dt;
			const next = (to: Phase) => {
				phase = to;
				s = 0;
			};
			switch (phase) {
				case "build":
					build(before);
					if (t >= builtAt + CLIMB_WAIT) {
						next("climb");
						climbFrom = [m.x, m.y];
						m.facing = base[0] < m.x ? -1 : 1;
						host.cue(BOING);
						host.stretch(-0.3);
						host.particles.push(...dust(host.random, m.x, m.y, 5));
					}
					return { input: NO_INPUT };
				case "climb":
					[m.x, m.y] = leapAt(climbFrom, tower(0).top, s / CLIMB);
					m.grounded = false;
					if (s < CLIMB) return "carried";
					next("sway");
					standTower(0, true);
					host.stretch(0.25);
					host.say(SAID.top);
					host.mess.shout(
						oneOf(host.random, TOP_SHOUTS),
						m.x,
						Math.max(4, m.y - 46),
					);
					host.cue(SNICKER);
					return "carried";
				case "sway": {
					const was = sway;
					sway =
						SWAY_FROM * Math.exp(SWAY_GROWTH * s) * Math.sin(8 * s + s * s);
					if (Math.sign(was) !== Math.sign(sway)) host.cue(CREAK);
					if (passed(s - dt, s, WOBBLE_AT)) {
						host.say(SAID.wobble);
						host.feel("sad", 3);
					}
					standTower(sway, true);
					if (s >= SWAY) next("topple");
					return "carried";
				}
				case "topple": {
					const k = clamp(s / TOPPLE, 0, 1);
					const angle = sway + (away * 1.3 - sway) * k * k;
					standTower(angle, true);
					if (s < TOPPLE) return "carried";
					crash(angle);
					next("fall");
					return { input: NO_INPUT };
				}
				case "fall":
					flyAll(dt);
					host.lean += away * TUMBLE * dt;
					if (!m.grounded) return { input: NO_INPUT };
					host.lean = away * FLAT;
					host.cue(THUD);
					host.shake = Math.max(host.shake, 3);
					host.particles.push(...dust(host.random, m.x, m.y, 8));
					next("lie");
					return { input: NO_INPUT };
				case "lie":
					flyAll(dt);
					if (passed(s - dt, s, 0.3)) {
						host.cue(WAH_WAH);
						host.say(SAID.dazed);
					}
					if (s < LIE) return { input: NO_INPUT };
					host.lean = 0;
					host.stretch(0.3);
					giveBack();
					next("back");
					return { input: NO_INPUT };
				case "back":
					return s < BACK ? { input: NO_INPUT } : undefined;
			}
		},
		draw() {},
		stop() {
			if (phase === "climb" || phase === "sway" || phase === "topple")
				letGo(host);
			host.lean = 0;
			giveBack();
		},
	};
};
