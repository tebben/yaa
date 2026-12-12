// A skateboard: Yap tears a long label off the page, slaps it down on
// wheels, hops on and pushes off along the floor or a panel's top, kicks a
// huge kickflip, the label spinning under it, and bails: the board stops
// dead, the wheels fly off and Yap tumbles head over heels into a heap. The
// label lies a moment and glides home.
import { HALF_WIDTH, NO_INPUT } from "../controller.ts";
import { between, clamp, ease, lerp, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { ellipse } from "../shapes.ts";
import { surfaceBelow } from "../world.ts";
import {
	type Antic,
	type AnticHost,
	type AnticStart,
	type Grip,
	passed,
	type Step,
} from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { fixed } from "./items.ts";
import { RIP } from "./noises.ts";
import { crownOf, reachFor, snatch } from "./snatch.ts";
import {
	type Flight,
	fling,
	fly,
	HANG,
	leapAt,
	letGo,
	onScreen,
	showAt,
} from "./toys.ts";

const SAID = {
	drop: [
		"Skate or die!",
		"Your label is a skateboard now.",
		"Cowabunga!",
		"Grind on this, nerd.",
		"Tony Hawk's Pro Debugger.",
		"Ollie? I barely know 'er.",
		"Shred the UI!",
		"Helmets are for people with something to protect.",
	],
	bail: [
		"I meant to do that.",
		"That's a feature.",
		"Ow. My everything.",
		"Your floor is broken. Fix it.",
		"Whoever laid out this page owes me a helmet.",
		"Nailed it. Kind of.",
		"Still cooler than your code review.",
		"Don't. Say. Anything.",
	],
};

// What makes a board: a label at least this wide, and no wider than this.
const NARROWEST = 16;
const WIDEST = 70;
const WHEEL = 1.2;
const GRAVITY = 1000;
// Slapping the board down, and hopping on.
const SLAP = 0.3;
const HOP = 0.3;
// The ride: two pushes, a cruise, the kickflip and a cruise to the bail,
// which comes this far short of the window's side at the latest.
const PUSHES: readonly number[] = [0.1, 0.55];
const PUSH = 1;
const CRUISE = 0.7;
const FLIP = 0.6;
const RUN_OUT = 0.9;
const SHORT = 60;
const ROLL_EVERY = 0.25;
// The tumble, and Yap in a heap after it.
const SPIN = 14;
const HEAP = 1.2;
const LIE = 1;
const LOOSE = 4;

// A wheel that came off.
const LOOSE_WHEEL = fixed([
	{ material: "orange", points: ellipse([0, 0], WHEEL, WHEEL) },
]);

const CLACK: Cue = [
	hiss(0, 0.06, 0.12, "bandpass", 1800),
	tone("triangle", 420, 0, 0.06, 0.1, 200),
];

const PUSH_CUE: Cue = [hiss(0, 0.18, 0.06, "lowpass", 700, 300)];

const ROLL: Cue = [hiss(0, 0.27, 0.035, "lowpass", 260, 200)];

const POP: Cue = [
	tone("triangle", 520, 0, 0.05, 0.14, 160),
	hiss(0, 0.04, 0.1, "highpass", 3000),
];

const WHOA: Cue = [tone("pulse25", 880, 0, 0.6, 0.06, 330, 0.04)];

const CRASH: Cue = [
	hiss(0, 0.45, 0.2, "lowpass", 1600, 150),
	tone("sine", 90, 0, 0.3, 0.2, 40),
	tone("triangle", 1300, 0.05, 0.08, 0.05),
	tone("triangle", 1700, 0.12, 0.06, 0.04),
];

type Phase =
	| { kind: "snatch" }
	| { kind: "slap"; from: Point }
	| { kind: "hop"; from: Point }
	| { kind: "ride" }
	| { kind: "tumble"; bounced: boolean }
	| { kind: "heap" }
	| { kind: "after" };

export const skate: AnticStart = (host, grips) => {
	const boards = onScreen(grips, host.world, WIDEST).filter(
		(grip) => grip.x2 - grip.x1 >= NARROWEST,
	);
	const grip = reachFor(host, boards, HANG);
	return grip === undefined ? undefined : ride(host, grip);
};

const ride = (host: AnticHost, grip: Grip): Antic => {
	const m = host.mover;
	const world = host.world;
	const width = grip.x2 - grip.x1;
	const height = grip.y2 - grip.y1;
	let phase: Phase = { kind: "snatch" };
	let t = 0;
	let putBack = false;
	let way: 1 | -1 = 1;
	// The board: its middle across, the ground under its wheels, how fast it
	// falls and rolls, how far it has, and how it turns.
	let x = 0;
	let ground = 0;
	let vy = 0;
	let speed = 0;
	let top = 120;
	let travelled = 0;
	let room = 0;
	let flipAt: number | undefined;
	let angle = 0;
	let lift = 0;
	// How high Yap is over the deck, in a kickflip.
	let hop = 0;
	let vx = 0;
	let board: Flight | undefined;

	const deck = () => ground - 2 * WHEEL - height;
	const boardAt = (): Point => [x, deck() + height / 2 - lift];
	const overhead = () => host.place([0, crownOf(host) - height / 2 - 1]);

	const tear = snatch(host, grip, { below: HANG, tug: 0.6, rip: RIP }, () =>
		showAt(grip, overhead(), 0),
	);

	// Rolls the board on, Yap on it: it falls off what ends under it and
	// lands on what is below. Whether it hit the window's side or landed
	// hard, which bails.
	const roll = (dt: number): boolean => {
		const before = ground;
		vy += GRAVITY * dt;
		ground += vy * dt;
		const next = x + way * speed * dt;
		x = clamp(next, HALF_WIDTH, world.width - HALF_WIDTH);
		travelled += speed * dt;
		const surface = surfaceBelow(world, x, Math.round(before));
		let hard = false;
		if (ground >= surface) {
			hard = vy > 260;
			if (vy > 120) host.cue(CLACK);
			ground = surface;
			vy = 0;
		}
		m.x = x;
		m.y = deck() - hop;
		showAt(grip, boardAt(), angle);
		return x !== next || hard;
	};

	// Two pushes up to speed, a cruise, the kickflip and a cruise on, until
	// the bail.
	const riding = (dt: number, before: number): Step => {
		if (PUSHES.some((at) => passed(before, t, at))) {
			speed = Math.min(top, speed + top * 0.5);
			host.cue(PUSH_CUE);
			host.stretch(0.12);
			host.particles.push(...dust(host.random, x - way * 5, ground, 3));
		}
		if (Math.floor(t / ROLL_EVERY) !== Math.floor(before / ROLL_EVERY))
			host.cue(ROLL);
		if (
			flipAt === undefined &&
			t > PUSH &&
			(travelled >= room * 0.45 || t >= PUSH + CRUISE)
		) {
			flipAt = t;
			host.cue(POP);
			host.stretch(-0.25);
			const [sx, sy] = host.place([0, crownOf(host)]);
			host.mess.shout("KICKFLIP!", sx, Math.max(4, sy - 30));
		}
		if (flipAt !== undefined) {
			const k = clamp((t - flipAt) / FLIP, 0, 1);
			// Clear of the board spinning under it, under the window's top.
			hop =
				Math.sin(Math.PI * k) *
				Math.min(width / 2 + 8, deck() + crownOf(host) - 4);
			lift = Math.sin(Math.PI * k) * 6;
			angle = way * Math.PI * 2 * ease(k);
			if (passed(before, t, flipAt + FLIP)) {
				host.cue(CLACK);
				host.stretch(-0.2);
				host.particles.push(...dust(host.random, x, ground, 5));
			}
		}
		const done =
			flipAt !== undefined &&
			t >= flipAt + FLIP &&
			(travelled >= room || t >= flipAt + FLIP + RUN_OUT);
		if (roll(dt) || done) bail();
		return "carried";
	};

	// The board stops dead, its wheels fly off, and Yap goes over the front.
	const bail = () => {
		hop = 0;
		lift = 0;
		board = fling(grip, boardAt(), -way * 70, -140, -way * 12);
		for (const side of [-1, 1])
			host.mess.toss(
				LOOSE_WHEEL,
				[x + side * (width / 2 - 3), ground - WHEEL],
				between(host.random, -60, 60),
				-between(host.random, 120, 200),
				9,
			);
		vx = way * Math.max(speed, 80) * 0.9;
		vy = -170;
		// Flailing, as in a fall.
		m.grounded = false;
		host.cue(WHOA);
		host.mess.shout("BAIL!", m.x, Math.max(4, m.y - 50));
		phase = { kind: "tumble", bounced: false };
		t = 0;
	};

	// Head over heels, bouncing once, off the window's side if it gets there.
	const tumble = (dt: number, bounced: boolean): Step => {
		const before = m.y;
		vy += GRAVITY * dt;
		m.x += vx * dt;
		m.y += vy * dt;
		host.lean += way * SPIN * dt;
		const inside = clamp(m.x, HALF_WIDTH, world.width - HALF_WIDTH);
		if (inside !== m.x) {
			m.x = inside;
			vx *= -0.4;
			host.cue(CLACK);
		}
		const surface = surfaceBelow(world, m.x, Math.round(before));
		if (m.y < surface) return "carried";
		m.y = surface;
		host.cue(CRASH);
		host.shake = Math.max(host.shake, 4);
		host.particles.push(...dust(host.random, m.x, m.y, 10));
		if (!bounced && vy > 120) {
			vy *= -0.4;
			vx *= 0.5;
			phase = { kind: "tumble", bounced: true };
			return "carried";
		}
		host.lean = (way * Math.PI) / 2;
		host.feel("dizzy", 2.5);
		host.say(SAID.bail);
		phase = { kind: "heap" };
		t = 0;
		return "carried";
	};

	// The wheels, while the board is on them.
	const scenery = (): Polygon[] => {
		if (phase.kind !== "slap" && phase.kind !== "hop" && phase.kind !== "ride")
			return [];
		const at = phase.kind === "slap" ? slapAt(phase.from) : boardAt();
		const c = Math.cos(angle);
		const s = Math.sin(angle);
		return [-1, 1].map((side): Polygon => {
			const u = side * (width / 2 - 3);
			const v = height / 2 + WHEEL;
			return {
				material: "orange",
				points: ellipse(
					[at[0] + u * c - v * s, at[1] + u * s + v * c],
					WHEEL,
					WHEEL,
				),
			};
		});
	};

	// Where the board is as it is slapped down in front of Yap.
	const slapAt = (from: Point): Point => {
		const k = ease(Math.min(1, t / SLAP));
		const to = boardAt();
		return [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			if (board !== undefined && fly(board, dt, world)) host.cue(CLACK);
			switch (phase.kind) {
				case "snatch": {
					const step = tear(dt);
					if (step !== undefined) return step;
					way = m.x < world.width / 2 ? 1 : -1;
					m.facing = way;
					x = m.x + way * (width / 2 + 6);
					ground = m.y;
					room = Math.max(
						0,
						(way > 0 ? world.width - x : x) - SHORT - width / 2,
					);
					top = clamp(room / 1.2, 80, 180);
					host.say(SAID.drop);
					phase = { kind: "slap", from: overhead() };
					t = 0;
					return { input: NO_INPUT };
				}
				case "slap":
					showAt(grip, slapAt(phase.from), 0);
					if (t < SLAP) return { input: NO_INPUT };
					host.cue(CLACK);
					host.particles.push(...dust(host.random, x, ground, 5));
					phase = { kind: "hop", from: [m.x, m.y] };
					t = 0;
					return { input: NO_INPUT };
				case "hop":
					[m.x, m.y] = leapAt(phase.from, [x, deck()], t / HOP);
					if (t < HOP) return "carried";
					host.stretch(-0.2);
					phase = { kind: "ride" };
					t = 0;
					return "carried";
				case "ride":
					return riding(dt, before);
				case "tumble":
					return tumble(dt, phase.bounced);
				case "heap":
					if (t < HEAP) return "carried";
					letGo(host);
					phase = { kind: "after" };
					t = 0;
					return { input: NO_INPUT };
				case "after": {
					const lying = board === undefined || board.lying;
					if ((lying && t >= LIE) || t >= LOOSE) {
						grip.putBack();
						putBack = true;
						return undefined;
					}
					return { input: NO_INPUT };
				}
			}
		},
		draw() {},
		scenery,
		stop() {
			if (!putBack) grip.putBack();
			putBack = true;
			letGo(host);
		},
	};
};
