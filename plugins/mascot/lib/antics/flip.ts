// A table flip: Yap stomps up to the widest label near it, leaps up and rips
// it off, holds it over its head and screams RAGE QUIT!, then flips it: it
// flies up spinning and crashes down upside down further off, and Yap storms
// off. The label glides back to its place after.
import { type Mover, NO_INPUT } from "../controller.ts";
import type { Draw } from "../forms.ts";
import { between, oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import { capsule } from "../shapes.ts";
import type { World } from "../world.ts";
import type { Antic, AnticHost, AnticStart, Grip, Step } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { RIP, TOSS } from "./noises.ts";
import { crownOf } from "./snatch.ts";
import {
	byDistance,
	type Flight,
	fling,
	fly,
	HANG,
	hangable,
	hangFrom,
	leapAt,
	leapTime,
	letGo,
	showAt,
} from "./toys.ts";

const SAID = {
	stomp: [
		"That's it.",
		"I've had it with this UI.",
		"Enough!",
		"You know what? No.",
		"This layout is personal.",
		"Who designed this? Never mind.",
	],
	flip: ["(╯°□°)╯︵ ┻━┻", "(ノಠ益ಠ)ノ彡┻━┻", "┻━┻ ︵ヽ(`Д´)ﾉ︵ ┻━┻"],
	storm: [
		"I'm going for a walk.",
		"Fix it yourself.",
		"Don't talk to me.",
		"I quit. Again.",
		"Put it back yourself. Oh wait.",
		"Not my problem anymore.",
		"I'm taking a mental health sprint.",
		"Reboot THAT.",
	],
};

// Big shouts as it screams, in the pixel font.
const SCREAMS = ["RAGE QUIT!", "AAARGH!", "WHY!?", "NOPE!"] as const;

const STOMP_TIME = 2;
const STOMP_PACE = 1.3;
const STOMP_EVERY = 0.28;
const CROUCH = 0.25;
const TUG = 0.45;
const SCREAM = 1;
// Yap storms off a few steps, slow and heavy, then the label lies LIE more.
const STORM = 0.6;
const STORM_PACE = 0.7;
const LIE = 0.8;
// What counts as a label to flip: wider than an icon, and not the page.
const NARROWEST = 10;
const WIDEST = 120;
const CHOICES = 4;
// How far over the top of Yap's head the label sits as it holds it up.
const OVERHEAD = 1;
const SHOUT_RISE = 30;

// A heavy foot coming down.
const STOMP: Cue = [
	tone("sine", 95, 0, 0.12, 0.16, 45),
	hiss(0, 0.08, 0.06, "lowpass", 600, 150),
];

// A strangled, wobbling scream.
const SCREAM_CUE: Cue = [
	tone("pulse25", 520, 0, 0.9, 0.07, 1100, 0.08),
	tone("pulse12", 780, 0.05, 0.85, 0.04, 1500, 0.1),
	hiss(0, 0.9, 0.05, "bandpass", 1400, 3000),
];

// The label coming down hard, clattering.
const CRASH: Cue = [
	hiss(0, 0.5, 0.22, "lowpass", 2600, 200),
	tone("sine", 80, 0, 0.35, 0.24, 35),
	tone("triangle", 1300, 0.02, 0.06, 0.05),
	tone("triangle", 900, 0.1, 0.06, 0.04),
	tone("triangle", 1600, 0.17, 0.05, 0.03),
];

// The widest label among the few nearest Yap that it can leap up to.
const pickLabel = (
	grips: readonly Grip[],
	m: Mover,
	world: World,
): Grip | undefined => {
	const labels = hangable(grips, world).filter(
		(grip) =>
			grip.x2 - grip.x1 >= NARROWEST &&
			grip.x2 - grip.x1 <= WIDEST &&
			grip.x1 >= 0 &&
			grip.x2 <= world.width,
	);
	const width = (grip: Grip) => grip.x2 - grip.x1;
	return byDistance(labels, [m.x, m.y - HANG])
		.slice(0, CHOICES)
		.sort((a, b) => width(b) - width(a))[0];
};

type Phase =
	| { kind: "stomp"; t: number }
	| { kind: "crouch"; t: number }
	| { kind: "leap"; t: number; from: Point; time: number }
	| { kind: "tug"; t: number }
	| { kind: "fall"; t: number }
	| { kind: "scream"; t: number }
	| { kind: "flying"; t: number; flight: Flight }
	| { kind: "storm"; t: number; direction: 1 | -1 }
	| { kind: "lying"; t: number };

export const flip: AnticStart = (host, grips) => {
	const label = pickLabel(grips, host.mover, host.world);
	return label === undefined ? undefined : flipping(host, label);
};

const flipping = (host: AnticHost, label: Grip): Antic => {
	const m = host.mover;
	const half = (label.y2 - label.y1) / 2;
	const goal = hangFrom(label);
	let phase: Phase = { kind: "stomp", t: 0 };
	let moved = false;
	let thrown: 1 | -1 = 1;
	host.say(SAID.stomp);
	host.feel("angry", 10);

	const show = (at: Point, angle: number) => {
		moved = true;
		showAt(label, at, angle);
	};

	// The label held up over Yap's head, shaking with rage.
	const overhead = (shake: number) => {
		const [x, y] = host.place([0, crownOf(host) - OVERHEAD]);
		show(
			[x + Math.sin(phase.t * 40) * shake, y - half],
			Math.sin(phase.t * 33) * 0.05 * shake,
		);
	};

	const stomp = () => {
		host.cue(STOMP);
		host.shake = Math.max(host.shake, 1.2);
		host.particles.push(...dust(host.random, m.x, m.y, 2));
	};

	const steps: Record<Phase["kind"], (dt: number) => Step | undefined> = {
		stomp: (dt) => {
			const before = phase.t - dt;
			if (
				Math.floor(phase.t / STOMP_EVERY) !== Math.floor(before / STOMP_EVERY)
			)
				stomp();
			const dx = goal[0] - m.x;
			if (Math.abs(dx) > 3 && phase.t < STOMP_TIME)
				return {
					input: { ...NO_INPUT, x: dx > 0 ? 1 : -1 },
					pace: STOMP_PACE,
				};
			if (!m.grounded) return { input: NO_INPUT };
			phase = { kind: "crouch", t: 0 };
			m.facing = goal[0] < m.x ? -1 : 1;
			host.stretch(0.3);
			return { input: NO_INPUT };
		},
		crouch: () => {
			if (phase.t < CROUCH) return { input: NO_INPUT };
			const from: Point = [m.x, m.y];
			phase = { kind: "leap", t: 0, from, time: leapTime(from, goal) };
			host.stretch(-0.3);
			host.particles.push(...dust(host.random, m.x, m.y, 5));
			return "carried";
		},
		leap: () => {
			if (phase.kind !== "leap") return "carried";
			[m.x, m.y] = leapAt(phase.from, goal, phase.t / phase.time);
			m.grounded = false;
			if (phase.t < phase.time) return "carried";
			phase = { kind: "tug", t: 0 };
			return "carried";
		},
		tug: () => {
			const s = phase.t;
			const wobble = Math.abs(Math.sin(s * 24)) * 1.5;
			m.x = goal[0];
			m.y = goal[1] + wobble;
			moved = true;
			label.move(0, wobble, Math.sin(s * 31) * 0.14);
			if (s < TUG) return "carried";
			host.cue(RIP);
			host.shake = Math.max(host.shake, 3);
			host.particles.push(...dust(host.random, goal[0], label.y2, 8));
			letGo(host);
			phase = { kind: "fall", t: 0 };
			return { input: NO_INPUT };
		},
		fall: () => {
			overhead(0);
			if (!m.grounded) return { input: NO_INPUT };
			// It goes the way with more room.
			thrown = m.x < host.world.width / 2 ? 1 : -1;
			m.facing = thrown;
			phase = { kind: "scream", t: 0 };
			host.cue(SCREAM_CUE);
			host.shake = Math.max(host.shake, 2.5);
			host.feel("angry", 6);
			const [x, y] = host.place([0, crownOf(host)]);
			host.mess.shout(
				oneOf(host.random, SCREAMS),
				x,
				y - 2 * half - SHOUT_RISE,
			);
			return { input: NO_INPUT };
		},
		scream: () => {
			overhead(1.2);
			if (phase.t < SCREAM) return { input: NO_INPUT };
			const [x, y] = host.place([0, crownOf(host) - OVERHEAD]);
			phase = {
				kind: "flying",
				t: 0,
				flight: fling(
					label,
					[x, y - half],
					thrown * between(host.random, 80, 130),
					-between(host.random, 230, 280),
					thrown * between(host.random, 9, 13),
				),
			};
			host.cue(TOSS);
			host.say(SAID.flip);
			host.stretch(-0.25);
			return { input: NO_INPUT };
		},
		flying: (dt) => {
			if (phase.kind !== "flying") return { input: NO_INPUT };
			const flight = phase.flight;
			// Off a side of the window it flies on; down on something it stops
			// dead, upside down.
			const falling = flight.vy > 0;
			const hit = fly(flight, dt, host.world);
			const landed = flight.lying || flight.vy <= 0;
			if (!(hit && falling && landed)) return { input: NO_INPUT };
			flight.lying = true;
			show([flight.x, flight.y], Math.PI * thrown);
			host.cue(CRASH);
			host.shake = Math.max(host.shake, 4.5);
			host.particles.push(...dust(host.random, flight.x, flight.y + half, 12));
			phase = { kind: "storm", t: 0, direction: thrown === 1 ? -1 : 1 };
			host.say(SAID.storm);
			return { input: NO_INPUT };
		},
		storm: (dt) => {
			if (phase.kind !== "storm" || phase.t >= STORM) {
				phase = { kind: "lying", t: 0 };
				return { input: NO_INPUT };
			}
			const before = phase.t - dt;
			if (
				Math.floor(phase.t / STOMP_EVERY) !== Math.floor(before / STOMP_EVERY)
			)
				stomp();
			return {
				input: { ...NO_INPUT, x: phase.direction },
				pace: STORM_PACE,
			};
		},
		lying: () => {
			if (phase.t < LIE) return { input: NO_INPUT };
			label.putBack();
			moved = false;
			return undefined;
		},
	};

	// Arms up under what Yap holds over its head.
	const arms = (draw: Draw) => {
		const top = crownOf(host) - OVERHEAD;
		for (const shoulder of host.shape.arms ?? []) {
			if (shoulder === undefined) continue;
			const hand: Point = [shoulder[0] * 1.3, top];
			draw.poly("limb", capsule(shoulder, hand, 0.9), shoulder);
		}
	};

	return {
		update(dt) {
			phase.t += dt;
			return steps[phase.kind](dt);
		},
		draw(draw) {
			if (phase.kind === "fall" || phase.kind === "scream") arms(draw);
		},
		stop() {
			if (moved) label.putBack();
			moved = false;
		},
	};
};
