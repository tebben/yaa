// Yap and the page: it leaps up to an icon or a label and either hangs from
// it, swinging, the thing tilting under its weight, or rips it off, runs
// with it and throws it. Either way the thing glides back to its place after.
import { keepInside, type Mover, NO_INPUT } from "../controller.ts";
import { LINES } from "../lines.ts";
import { between, clamp, ease, lerp, oneOf, type Random } from "../math.ts";
import { dust } from "../particles.ts";
import { surfaceBelow, type World } from "../world.ts";
import type { Antic, AnticHost, AnticStart, Grip, Step } from "./antic.ts";
import { BOING, CLINK, RIP, SNICKER, TOSS } from "./noises.ts";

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

// Yap's feet below what it hangs from, as its hands reach up to it.
export const HANG = 20;
const CROUCH = 0.3;
const HANG_TIME = 3;
const TUG = 0.6;
const RUN = 1.2;
const LIE = 1.5;
const GRAVITY = 700;

// What Yap goes for: something not too wide that it can hang from above the
// floor, one of those nearest it.
export const pickGrip = (
	grips: readonly Grip[],
	m: Mover,
	world: World,
	random: Random,
): Grip | undefined => {
	const reachable = grips.filter(
		(grip) =>
			grip.x2 - grip.x1 < 80 &&
			grip.x1 >= 0 &&
			grip.x2 <= world.width &&
			grip.y2 + HANG < world.floor - 2,
	);
	const distance = (grip: Grip) =>
		Math.abs((grip.x1 + grip.x2) / 2 - m.x) + Math.abs(grip.y2 + HANG - m.y);
	const nearest = [...reachable]
		.sort((a, b) => distance(a) - distance(b))
		.slice(0, 5);
	return nearest.length === 0 ? undefined : oneOf(random, nearest);
};

type Phase =
	| { kind: "crouch"; t: number }
	| { kind: "leap"; t: number; from: readonly [number, number]; time: number }
	| { kind: "hang"; t: number }
	| { kind: "tug"; t: number }
	| { kind: "fall"; t: number }
	| { kind: "run"; t: number; direction: 1 | -1 }
	| { kind: "flying"; t: number }
	| { kind: "lying"; t: number };

export const grab: AnticStart = (host, grips) => {
	const grip = pickGrip(grips, host.mover, host.world, host.random);
	return grip === undefined ? undefined : hangOrRip(host, grip);
};

const hangOrRip = (host: AnticHost, grip: Grip): Antic => {
	const m = host.mover;
	const rip = host.random() < 0.5;
	const cx = (grip.x1 + grip.x2) / 2;
	const cy = (grip.y1 + grip.y2) / 2;
	const half = (grip.y2 - grip.y1) / 2;
	const goal = { x: cx, y: grip.y2 + HANG };
	let phase: Phase = { kind: "crouch", t: 0 };
	// The thing once ripped off: where it is from its place, and its speed.
	const thing = { dx: 0, dy: 0, vx: 0, vy: 0, angle: 0, spin: 0 };
	m.facing = goal.x < m.x ? -1 : 1;
	host.stretch(0.3);

	// Back to Yap's own feet, in whole pixels, falling from where it is:
	// inside the window, which a swing near its side may have left.
	const drop = () => {
		host.lean = 0;
		m.x = Math.round(m.x);
		keepInside(m, host.world);
		m.y = Math.round(m.y);
		m.rx = 0;
		m.ry = 0;
		m.vx = 0;
		m.vy = 0;
		m.grounded = false;
	};

	// The thing in Yap's hand.
	const carry = () => {
		const [hx, hy] = host.place(host.shape.hand);
		thing.dx = hx - cx;
		thing.dy = hy - half - cy;
		thing.angle = 0.35 * m.facing;
		grip.move(thing.dx, thing.dy, thing.angle);
	};

	const steps: Record<Phase["kind"], (dt: number) => Step | undefined> = {
		crouch: () => {
			if (phase.t < CROUCH) return { input: NO_INPUT };
			const distance = Math.hypot(goal.x - m.x, goal.y - m.y);
			phase = {
				kind: "leap",
				t: 0,
				from: [m.x, m.y],
				time: clamp(distance / 260, 0.45, 0.9),
			};
			host.stretch(-0.3);
			host.cue(BOING);
			host.particles.push(...dust(host.random, m.x, m.y, 5));
			return "carried";
		},
		leap: () => {
			if (phase.kind !== "leap") return "carried";
			const k = ease(clamp(phase.t / phase.time, 0, 1));
			const [fx, fy] = phase.from;
			const arc = Math.min(60, Math.abs(goal.y - fy) * 0.4 + 24);
			m.x = lerp(fx, goal.x, k);
			m.y = lerp(fy, goal.y, k) - Math.sin(k * Math.PI) * arc;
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
			m.x = goal.x + Math.sin(angle) * HANG;
			m.y = grip.y2 + Math.cos(angle) * HANG;
			host.lean = angle;
			grip.move(Math.sin(angle) * 2, 1.5, angle * 0.7);
			if (s < HANG_TIME) return "carried";
			grip.putBack();
			drop();
			return undefined;
		},
		tug: () => {
			const s = phase.t;
			m.x = goal.x;
			m.y = goal.y + Math.abs(Math.sin(s * 22)) * 1.5;
			grip.move(0, Math.abs(Math.sin(s * 22)) * 1.5, Math.sin(s * 30) * 0.12);
			if (s < TUG) return "carried";
			host.cue(RIP);
			host.shake = Math.max(host.shake, 3);
			host.particles.push(...dust(host.random, cx, grip.y2, 8));
			drop();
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
			phase = { kind: "flying", t: 0 };
			thing.vx = m.facing * between(host.random, 90, 150);
			thing.vy = -between(host.random, 180, 240);
			thing.spin = m.facing * between(host.random, 6, 10);
			host.cue(TOSS);
			host.say(LINES.litter);
			return { input: NO_INPUT };
		},
		flying: (dt) => {
			thing.vy += GRAVITY * dt;
			thing.dx += thing.vx * dt;
			thing.dy += thing.vy * dt;
			thing.angle += thing.spin * dt;
			grip.move(thing.dx, thing.dy, thing.angle);
			const x = cx + thing.dx;
			const bottom = cy + thing.dy + half;
			const floor = surfaceBelow(
				host.world,
				x,
				Math.round(bottom - thing.vy * dt),
			);
			const out = x < -20 || x > host.world.width + 20;
			if (!out && (thing.vy < 0 || bottom < floor)) return { input: NO_INPUT };
			thing.dy = floor - half - cy;
			grip.move(thing.dx, thing.dy, thing.angle);
			host.cue(CLINK);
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
