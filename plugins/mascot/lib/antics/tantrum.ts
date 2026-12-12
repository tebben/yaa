// A tantrum: Yap throws itself on the floor face down and pounds it, rolls
// onto its back and kicks, wailing, sobbing and crying, the window shaking
// harder each second, with big shouts. Then it stops at once, gets up, dusts
// itself off and carries on as if nothing happened.
import { NO_INPUT } from "../controller.ts";
import { clamp, ease, lerp } from "../math.ts";
import { drops, dust } from "../particles.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, type Tone, tone } from "./cue.ts";
import { letGo } from "./toys.ts";

const SAID = {
	scream: [
		"It's not FAIR!",
		"I didn't want your stupid PR anyway!",
		"Nobody reviews MY code!",
		"Why does it always fail on CI?!",
		"I hate YAML! I HATE IT!",
		"You never let me push to main!",
		"Five more minutes!",
		"I wanted TABS!",
	],
	calm: [
		"Anyway.",
		"Where were we?",
		"So. Your code.",
		"As I was saying.",
		"Moving on.",
		"Right. Back to work.",
		"Anyway, how's your day?",
	],
};

// Down on its face, over onto its back, kicking, and back up, as turns of
// the body about its middle.
const DOWN = 0.35;
const ROLL = [3, 3.4] as const;
const STOP = 5.9;
const UP = 6.15;
const DUSTS: readonly number[] = [6.45, 6.85];
const CALM = 7.3;
const END = 8.4;
// How often a fist hits the floor, and the kicks.
const POUND = 0.2;
const KICK = 35;
const SHOUTS: readonly (readonly [number, string])[] = [
	[0.05, "NO NO NO!"],
	[1.8, "WAAAAH!"],
	[3.6, "WAAAAH!"],
	[5, "NO NO NO!"],
];

const THUD: Cue = [
	tone("sine", 90, 0, 0.3, 0.22, 40),
	hiss(0, 0.2, 0.1, "lowpass", 800, 150),
];
const THUMP: Cue = [
	tone("sine", 120, 0, 0.12, 0.14, 50),
	hiss(0, 0.08, 0.06, "lowpass", 600),
];
const BRUSH: Cue = [
	hiss(0, 0.1, 0.05, "bandpass", 2500),
	hiss(0.15, 0.1, 0.05, "bandpass", 2800),
];

// Three long wails, each rising, cracking at its top and breaking into
// sobs, louder and higher each time, ending the moment the tantrum stops.
const wail = (): Cue => {
	const parts: Tone[] = [];
	const starts = [0, 1.85, 3.7];
	for (const [k, at] of starts.entries()) {
		const low = 500 + k * 50;
		const length = k === 2 ? STOP - DOWN - at : 1.3;
		parts.push(
			tone("pulse25", low, at, length, 0.06 + k * 0.01, low * 1.5, 0.05),
			tone("triangle", low / 2, at, length, 0.05, low * 0.75, 0.05),
		);
		if (k === 2) break;
		parts.push(tone("pulse12", 1300, at + 1.3, 0.16, 0.05, 600));
		for (let sob = 0; sob < 2; sob++)
			parts.push(tone("pulse25", 430, at + 1.5 + sob * 0.17, 0.11, 0.06, 320));
	}
	return [...parts, hiss(0, STOP - DOWN, 0.02, "lowpass", 1200)];
};

const WAIL = wail();

export const tantrum = (host: AnticHost): Antic => {
	const m = host.mover;
	const f = m.facing;
	const floor = m.y;
	let t = 0;
	let pounds = 0;
	host.say(SAID.scream);
	host.feel("angry", STOP);
	host.stretch(0.3);

	// How far below Yap's feet its lowest point is, turned by `turn`, as
	// `place` turns it about its middle.
	const lowest = (turn: number) => {
		const c = Math.cos(turn);
		const s = Math.sin(turn);
		return Math.max(
			...host.shape.outline.map(([x, y]) => -8 + x * f * s + (y + 8) * c),
		);
	};
	const rest = lowest(0);

	// Turned by `turn`, Yap lies on the floor rather than in it: standing it
	// keeps its feet, lying on its side it rests on its body.
	const lie = (turn: number) => {
		const c = Math.cos(turn);
		host.lean = turn;
		m.y = floor + rest * c * c - lowest(turn);
		m.vx = 0;
		m.vy = 0;
	};

	// Tears from both eyes, flying off.
	const cry = () => {
		for (const eye of host.shape.face.eyes) {
			const [x, y] = host.place(eye);
			host.particles.push(
				...drops(host.random, x, y, 1, { x: [-40, 40], y: [-90, -40] }),
			);
		}
	};

	// A fist or a heel hits the floor, beside Yap's head or its feet.
	const pound = () => {
		pounds++;
		const side = pounds % 2 === 0 ? 1 : -1;
		host.cue(THUMP);
		host.particles.push(...dust(host.random, m.x + side * 10, floor, 3));
		host.stretch(side * 0.12);
		host.shake = Math.max(host.shake, 1 + Math.floor(t) * 0.7);
	};

	const turnAt = (): number => {
		const down = (Math.PI / 2) * f;
		if (t < DOWN) return down * ease(t / DOWN) ** 2;
		if (t < ROLL[0]) return down + Math.sin(t * 40) * 0.08;
		if (t < ROLL[1])
			return lerp(down, 3 * down, ease((t - ROLL[0]) / (ROLL[1] - ROLL[0])));
		if (t < STOP) return 3 * down + Math.sin(t * KICK) * 0.18;
		return lerp(
			3 * down,
			4 * down,
			ease(clamp((t - STOP) / (UP - STOP), 0, 1)),
		);
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			for (const [at, text] of SHOUTS)
				if (passed(before, t, at)) host.mess.shout(text, m.x, floor - 70);
			if (passed(before, t, DOWN)) {
				host.cue(THUD);
				host.cue(WAIL);
				host.shake = Math.max(host.shake, 3);
				host.stretch(0.35);
				host.particles.push(...dust(host.random, m.x, floor, 10));
			}
			if (t > DOWN && t < STOP) {
				if (Math.floor(t / POUND) !== Math.floor(before / POUND)) pound();
				if (host.random() < dt * 8) cry();
			}
			if (passed(before, t, STOP)) host.feel("idle", END - STOP);
			if (t < UP) {
				lie(turnAt());
				return "carried";
			}
			if (passed(before, t, UP)) {
				m.y = floor;
				letGo(host);
			}
			for (const at of DUSTS)
				if (passed(before, t, at)) {
					host.cue(BRUSH);
					host.stretch(0.08);
					host.particles.push(...dust(host.random, m.x, m.y - 6, 4));
				}
			if (passed(before, t, CALM)) host.say(SAID.calm);
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw() {},
		stop() {
			if (t < UP) letGo(host);
		},
	};
};
