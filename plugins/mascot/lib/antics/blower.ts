// A leaf blower: Yap pulls one out, revs it and walks the window blasting
// it, the litter flying off in gusts, dust and grit streaming from the
// nozzle and the icons and labels in its wind fluttering and tilting away;
// halfway it turns to blow the other way, then it sputters out.
import { NO_INPUT } from "../controller.ts";
import type { Draw } from "../forms.ts";
import { between, oneOf, type Point } from "../math.ts";
import { SOOT } from "../palette.ts";
import { dust, type Particle } from "../particles.ts";
import { box, capsule, ellipse } from "../shapes.ts";
import { type AnticStart, type Grip, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";

const SAID = {
	start: [
		"Cleaning up your codebase.",
		"Spring cleaning!",
		"Blowing away your tech debt.",
		"Leaf it to me.",
		"Garbage collection, the loud way.",
		"Dust? In MY window?",
		"Don't mind me. Gardening.",
		"Who needs a linter?",
	],
	turn: [
		"Missed a spot.",
		"And the other side.",
		"Hold still, I'm cleaning.",
		"Your desktop is next.",
		"It's 7 a.m. somewhere.",
	],
};

const REV = 0.9;
const TURN = 4.2;
const STOP = 7.2;
const AWAY = 7.7;
const END = 8.1;
// A gust every so often, how far it reaches and how hard it blows.
const GUST = 0.35;
const REACH = 100;
const BLAST = 260;
// How slowly Yap walks while it blows, and how near the window's side it
// stops walking.
const PACE = 0.3;
const SIDE = 26;
// The nozzle's tilt down to the floor.
const TILT = 0.15;
const SHOUT_RISE = 40;
const SHOUTS = ["WHOOOSH!", "BRRRRRR!", "OUTTA HERE!", "VRRRRM!"] as const;

const REVVING: Cue = [
	tone("pulse", 80, 0, 0.9, 0.08, 240),
	tone("pulse", 120, 0.25, 0.5, 0.05, 320),
	hiss(0, 0.8, 0.05, "lowpass", 500, 2400),
];

const WIND: Cue = [
	hiss(0, GUST * 1.4, 0.06, "bandpass", 1200, 2600),
	hiss(0, GUST, 0.025, "highpass", 5000),
];

const SPUTTER: Cue = [
	tone("pulse", 200, 0, 0.5, 0.06, 60),
	hiss(0.1, 0.1, 0.06, "lowpass", 800),
	hiss(0.3, 0.1, 0.05, "lowpass", 700),
];

// The blower in the hand at `hand`, its nozzle tilted down to the floor,
// shaking by `shake`.
const leafBlower = (draw: Draw, hand: Point, shake: number) => {
	const [x, y] = hand;
	draw.rotated(hand, TILT + shake, () => {
		draw.poly("orange", capsule([x + 1, y], [x + 14, y], 1.1), hand);
		draw.poly("plastic", capsule([x + 12.5, y], [x + 15.5, y], 1.3), hand);
		draw.poly("orange", box(x - 5, y - 4.4, x + 1.5, y + 1.6), hand);
		draw.poly("yellow", box(x - 4.4, y - 3, x + 0.8, y - 2.2), hand);
		draw.poly("plastic", box(x - 5.6, y - 1.2, x - 1.4, y + 2.2), hand);
		draw.poly(
			"plastic",
			capsule([x - 4, y - 5.4], [x + 1, y - 5.4], 0.7),
			hand,
		);
		draw.poly("metal", ellipse([x - 5.8, y - 2.8], 0.7, 0.7), hand);
	});
};

// The nozzle's end in form space, for a hand at `hand`.
const nozzle = ([x, y]: Point): Point => [
	x + 15.6 * Math.cos(TILT),
	y + 15.6 * Math.sin(TILT),
];

// How a grip flutters: how hard the wind has it now, which way it blows,
// and where in its flutter it is.
type Flutter = { gust: number; direction: 1 | -1; phase: number };

export const blower: AnticStart = (host, grips) => {
	const m = host.mover;
	let t = 0;
	// It blows toward the side with more room first.
	let direction: 1 | -1 = m.x < host.world.width / 2 ? 1 : -1;
	const flutters = new Map<Grip, Flutter>();

	const shout = (texts: readonly string[]) => {
		if (host.mess.shouts.length > 0) return;
		const [x, y] = host.place([0, -16]);
		host.mess.shout(oneOf(host.random, texts), x, y - SHOUT_RISE);
	};

	const putBack = () => {
		for (const grip of flutters.keys()) grip.putBack();
		flutters.clear();
	};

	// Grit and streaks out of the nozzle, the floor ahead kicked up and a
	// dirty cloud rolling off.
	const spray = (dt: number, [x, y]: Point) => {
		const wind: Particle[] = [];
		if (host.random() < dt * 40)
			wind.push({
				kind: "dust",
				x,
				y: y + between(host.random, -1.5, 1.5),
				vx: direction * between(host.random, 160, 280),
				vy: between(host.random, -50, -10),
				age: 0,
				life: between(host.random, 0.25, 0.5),
			});
		if (host.random() < dt * 12)
			wind.push({
				kind: "dust",
				x: x + direction * between(host.random, 8, 50),
				y: m.y - 1,
				vx: direction * between(host.random, 80, 160),
				vy: -between(host.random, 30, 80),
				age: 0,
				life: between(host.random, 0.3, 0.6),
			});
		host.particles.push(...wind);
		if (host.random() < dt * 6)
			host.mess.puff({
				x: x + direction * 4,
				y,
				vx: direction * between(host.random, 60, 110),
				vy: -between(host.random, 2, 10),
				radius: 1.2,
				grow: between(host.random, 5, 9),
				thick: 0.3,
				life: between(host.random, 0.6, 1.1),
				tint: SOOT,
			});
	};

	// The icons and labels in the wind's cone ahead of the nozzle flutter
	// and tilt away, harder the nearer; out of it they settle and go home.
	const flutter = (dt: number, [x, y]: Point, blowing: boolean) => {
		for (const grip of grips) {
			const ahead = ((grip.x1 + grip.x2) / 2 - x) * direction;
			const across = Math.abs((grip.y1 + grip.y2) / 2 - y);
			const inWind =
				blowing && ahead > -6 && ahead < REACH && across < 16 + ahead * 0.6;
			const target = inWind ? 1 - Math.max(0, ahead) / REACH : 0;
			const f = flutters.get(grip) ?? {
				gust: 0,
				direction,
				phase: between(host.random, 0, Math.PI * 2),
			};
			if (target > f.gust) {
				f.gust += (target - f.gust) * Math.min(1, dt * 8);
				f.direction = direction;
			} else f.gust *= Math.exp(-3 * dt);
			if (f.gust < 0.02) {
				if (flutters.delete(grip)) grip.putBack();
				continue;
			}
			flutters.set(grip, f);
			const g = f.gust;
			const s = t + f.phase;
			grip.move(
				f.direction * g * 7 + Math.sin(s * 23) * g * 1.5,
				-g * 2 + Math.sin(s * 37) * g * 1.2,
				f.direction * g * 0.4 + Math.sin(s * 29) * g * 0.25,
			);
		}
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			if (before === 0) {
				host.say(SAID.start);
				host.feel("angry", STOP);
				host.cue(REVVING);
			}
			if (t >= END) {
				putBack();
				return undefined;
			}
			const blowing = t >= REV && t < STOP;
			const tip = host.place(nozzle(host.shape.hand));
			flutter(dt, tip, blowing);
			if (t < REV) {
				host.engine = 0.2 + (0.45 * t) / REV;
				return { input: NO_INPUT };
			}
			if (!blowing) {
				if (passed(before, t, STOP)) {
					host.cue(SPUTTER);
					host.particles.push(...dust(host.random, tip[0], tip[1], 3));
				}
				host.engine = t < AWAY ? 0.1 : undefined;
				return { input: NO_INPUT };
			}
			if (passed(before, t, REV)) shout(["WHOOOSH!"]);
			if (passed(before, t, TURN)) {
				direction = direction > 0 ? -1 : 1;
				host.say(SAID.turn);
				shout(SHOUTS);
			}
			host.engine = 0.6 + 0.08 * Math.sin(t * 13);
			if (Math.floor(t / GUST) !== Math.floor(before / GUST)) {
				host.mess.blow(tip[0], tip[1], direction, REACH, BLAST);
				host.cue(WIND);
				host.shake = Math.max(host.shake, 0.8);
			}
			spray(dt, tip);
			m.facing = direction;
			const wall = direction > 0 ? host.world.width - m.x < SIDE : m.x < SIDE;
			return {
				input: { ...NO_INPUT, x: wall ? 0 : direction },
				pace: PACE,
			};
		},
		draw(draw) {
			if (t >= AWAY) return;
			const running = t >= REV && t < STOP;
			leafBlower(draw, host.shape.hand, running ? 0.05 * Math.sin(t * 70) : 0);
		},
		stop() {
			putBack();
		},
	};
};
