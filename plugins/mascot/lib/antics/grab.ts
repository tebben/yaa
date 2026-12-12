// Yap and the page: it leaps up to an icon or a label and either hangs from
// it, swinging, the thing tilting under its weight, or rips it off, runs
// with it and throws it. Either way the thing glides back to its place after.
import { type Mover, NO_INPUT } from "../controller.ts";
import { LINES } from "../lines.ts";
import { between, oneOf, type Point, type Random } from "../math.ts";
import { dust } from "../particles.ts";
import type { World } from "../world.ts";
import type { Antic, AnticHost, AnticStart, Grip, Step } from "./antic.ts";
import { BOING, CLINK, RIP, SNICKER, TOSS } from "./noises.ts";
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
	hang: [
		"Wheee!",
		"This one was loose anyway.",
		"Hang in there. Ha.",
		"Look, no hands! Wait.",
		"Swinging into the weekend.",
		"Monkey mode.",
		"Is this load-bearing?",
	],
	yoink: [
		"Yoink!",
		"Mine now.",
		"You weren't using that.",
		"Finders keepers.",
		"Borrowing it. Forever.",
		"This is mine now. Legally.",
		"Thanks for the donation.",
	],
};

const CROUCH = 0.3;
const HANG_TIME = 3;
const TUG = 0.6;
const RUN = 1.2;
const LIE = 1.5;

// What Yap goes for: something not too wide that it can hang from above the
// floor, one of those nearest it.
export const pickGrip = (
	grips: readonly Grip[],
	m: Mover,
	world: World,
	random: Random,
): Grip | undefined => {
	const reachable = hangable(grips, world).filter(
		(grip) => grip.x2 - grip.x1 < 80 && grip.x1 >= 0 && grip.x2 <= world.width,
	);
	const nearest = byDistance(reachable, [m.x, m.y - HANG]).slice(0, 5);
	return nearest.length === 0 ? undefined : oneOf(random, nearest);
};

type Phase =
	| { kind: "crouch"; t: number }
	| { kind: "leap"; t: number; from: Point; time: number }
	| { kind: "hang"; t: number }
	| { kind: "tug"; t: number }
	| { kind: "fall"; t: number }
	| { kind: "run"; t: number; direction: 1 | -1 }
	| { kind: "flying"; t: number; flight: Flight }
	| { kind: "lying"; t: number };

export const grab: AnticStart = (host, grips) => {
	const grip = pickGrip(grips, host.mover, host.world, host.random);
	return grip === undefined ? undefined : hangOrRip(host, grip);
};

const hangOrRip = (host: AnticHost, grip: Grip): Antic => {
	const m = host.mover;
	const rip = host.random() < 0.5;
	const half = (grip.y2 - grip.y1) / 2;
	const goal = hangFrom(grip);
	let phase: Phase = { kind: "crouch", t: 0 };
	m.facing = goal[0] < m.x ? -1 : 1;
	host.stretch(0.3);

	// The thing in Yap's hand.
	const carry = () => {
		const [hx, hy] = host.place(host.shape.hand);
		showAt(grip, [hx, hy - half], 0.35 * m.facing);
	};

	const steps: Record<Phase["kind"], (dt: number) => Step | undefined> = {
		crouch: () => {
			if (phase.t < CROUCH) return { input: NO_INPUT };
			const from: Point = [m.x, m.y];
			phase = { kind: "leap", t: 0, from, time: leapTime(from, goal) };
			host.stretch(-0.3);
			host.cue(BOING);
			host.particles.push(...dust(host.random, m.x, m.y, 5));
			return "carried";
		},
		leap: () => {
			if (phase.kind !== "leap") return "carried";
			[m.x, m.y] = leapAt(phase.from, goal, phase.t / phase.time);
			m.grounded = false;
			if (phase.t < phase.time) return "carried";
			phase = { kind: rip ? "tug" : "hang", t: 0 };
			host.say(rip ? SAID.yoink : SAID.hang);
			host.stretch(0.2);
			return "carried";
		},
		hang: () => {
			const s = phase.t;
			const angle = 0.55 * Math.exp(-0.55 * s) * Math.sin(4.2 * s) * m.facing;
			m.x = goal[0] + Math.sin(angle) * HANG;
			m.y = grip.y2 + Math.cos(angle) * HANG;
			host.lean = angle;
			grip.move(Math.sin(angle) * 2, 1.5, angle * 0.7);
			if (s < HANG_TIME) return "carried";
			grip.putBack();
			letGo(host);
			return undefined;
		},
		tug: () => {
			const s = phase.t;
			m.x = goal[0];
			m.y = goal[1] + Math.abs(Math.sin(s * 22)) * 1.5;
			grip.move(0, Math.abs(Math.sin(s * 22)) * 1.5, Math.sin(s * 30) * 0.12);
			if (s < TUG) return "carried";
			host.cue(RIP);
			host.shake = Math.max(host.shake, 3);
			host.particles.push(...dust(host.random, goal[0], grip.y2, 8));
			letGo(host);
			phase = { kind: "fall", t: 0 };
			return { input: NO_INPUT };
		},
		fall: () => {
			carry();
			if (!m.grounded) return { input: NO_INPUT };
			phase = {
				kind: "run",
				t: 0,
				direction: m.x < host.world.width / 2 ? 1 : -1,
			};
			return { input: NO_INPUT };
		},
		run: () => {
			carry();
			if (phase.kind !== "run" || phase.t < RUN)
				return {
					input: { ...NO_INPUT, x: phase.kind === "run" ? phase.direction : 0 },
					pace: 1.6,
				};
			const [hx, hy] = host.place(host.shape.hand);
			phase = {
				kind: "flying",
				t: 0,
				flight: fling(
					grip,
					[hx, hy - half],
					m.facing * between(host.random, 90, 150),
					-between(host.random, 180, 240),
					m.facing * between(host.random, 6, 10),
				),
			};
			host.cue(TOSS);
			host.say(LINES.litter);
			return { input: NO_INPUT };
		},
		flying: (dt) => {
			if (phase.kind !== "flying") return { input: NO_INPUT };
			if (fly(phase.flight, dt, host.world)) host.cue(CLINK);
			if (!phase.flight.lying) return { input: NO_INPUT };
			host.cue(SNICKER);
			phase = { kind: "lying", t: 0 };
			return { input: NO_INPUT };
		},
		lying: () => {
			if (phase.t < LIE) return { input: NO_INPUT };
			grip.putBack();
			return undefined;
		},
	};

	let putBack = false;
	return {
		update(dt) {
			phase.t += dt;
			const step = steps[phase.kind](dt);
			if (step === undefined) putBack = true;
			return step;
		},
		draw() {},
		stop() {
			host.lean = 0;
			if (!putBack) grip.putBack();
			putBack = true;
		},
	};
};
