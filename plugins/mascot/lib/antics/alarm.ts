// A car alarm: Yap walks clear of the window's sides, turns into a small
// parked car, and its alarm goes off through every pattern there is, the
// lights flashing, the car rocking and Yap's glow switching red and orange
// with them. Nobody comes. It stops, a beat of silence, one more burst, and
// Yap turns back.
import { NO_INPUT } from "../controller.ts";
import type { Draw, Form } from "../forms.ts";
import type { Point } from "../math.ts";
import { box, ellipse, outline } from "../shapes.ts";
import { type Antic, type AnticHost, makeRoom, passed } from "./antic.ts";
import { type Cue, hiss, later, tone } from "./cue.ts";

const SAID = [
	"Don't touch my car.",
	"Who touched it?!",
	"Step away from the vehicle.",
	"It's a feature, not a false alarm.",
	"Sorry, can't hear you.",
	"This is how I page on-call.",
	"Alarm fatigue is a you problem.",
];

const AFTER = [
	"Don't touch my car.",
	"Nobody came. Typical.",
	"I'll be here all day.",
];

const WHEEL = 3.4;

// A car's wheel in its arch: a tyre and a hubcap.
const wheel = (draw: Draw, hub: Point) => {
	draw.poly("void", ellipse(hub, WHEEL + 1, WHEEL + 1), [hub[0], -6]);
	draw.poly("void", ellipse(hub, WHEEL, WHEEL), hub);
	draw.poly("metal", ellipse(hub, 1.7, 1.7), hub);
	draw.poly("void", ellipse(hub, 0.5, 0.5), hub);
};

// Where its lights are: the headlight up front and the indicator at the
// back.
const HEADLIGHT: Point = [15, -6.6];
const INDICATOR: Point = [-15, -6.8];

// A small red hatchback, parked, the eyes looking out of its side window.
// Its lights are drawn unlit; the alarm lights them.
export const CAR: Form = {
	label: "Car",
	outline: outline(
		[
			[-14, -3],
			[14, -3],
			[15.5, -4.5],
			[15.5, -7.5],
			[14, -9],
			[8, -9.6],
			[5.5, -14.5],
			[3.5, -15.6],
			[-6, -15.6],
			[-8.5, -14.5],
			[-11, -9.6],
			[-14.5, -9],
			[-15.5, -7.5],
			[-15.5, -4.5],
		],
		1,
	),
	face: {
		hollow: [-0.5, -12.4, 0, 0],
		rim: false,
		eyes: [
			[-2.5, -12.4],
			[1.5, -12.4],
		],
	},
	feet: [],
	hand: [16, -8],
	mouth: [8, -8],
	extra(draw) {
		draw.poly(
			"red",
			[
				[-14.6, -3.6],
				[14.6, -3.6],
				[15, -4.6],
				[15, -7.4],
				[13.8, -8.6],
				[-14.2, -8.6],
				[-15, -7.4],
				[-15, -4.6],
			],
			[0, -6],
		);
		draw.poly(
			"red",
			[
				[-10.6, -8.4],
				[7.6, -8.4],
				[5.2, -14],
				[3.4, -15],
				[-5.8, -15],
				[-8.2, -14],
			],
			[0, -12],
		);
		draw.poly(
			"blue",
			[
				[-8.8, -9.8],
				[6, -9.8],
				[4.4, -13.4],
				[3, -14.2],
				[-5.4, -14.2],
				[-7.4, -13.4],
			],
			[0, -12],
		);
		draw.poly("red", box(6.2, -10.8, 7.8, -9.6), [7, -10]);
		draw.poly("void", box(-1.2, -8.6, -0.8, -4.4), [-1, -6]);
		draw.poly("metal", box(-4, -7.6, -2.4, -7), [-3, -7]);
		draw.poly("metal", box(13.4, -4.6, 16.2, -3.2), [15, -4]);
		draw.poly("metal", box(-16.2, -4.6, -13.4, -3.2), [-15, -4]);
		draw.poly("yellow", ellipse(HEADLIGHT, 0.9, 1), HEADLIGHT);
		draw.poly("orange", box(-15.4, -7.8, -14.4, -5.8), INDICATOR);
		wheel(draw, [-9.5, -WHEEL]);
		wheel(draw, [9.5, -WHEEL]);
	},
};

// Half the car's length, to keep it inside the window.
const HALF = 17;

// The classic patterns: a siren sweeping up and down, rapid beeps, a
// rising whoop and a two-note horn. Each sounds `count` times.
const siren = (count: number): Cue =>
	Array.from({ length: count }, (_, k) => [
		tone("pulse25", 700, k * 0.8, 0.4, 0.09, 1400),
		tone("pulse25", 1400, k * 0.8 + 0.4, 0.4, 0.09, 700),
	]).flat();

const beeps = (count: number): Cue =>
	Array.from({ length: count }, (_, k) => [
		tone("pulse", 1800, k * 0.12, 0.07, 0.06),
		tone("pulse25", 900, k * 0.12, 0.07, 0.03),
	]).flat();

const whoops = (count: number): Cue =>
	Array.from({ length: count }, (_, k) =>
		tone("pulse25", 400, k * 0.4, 0.38, 0.08, 1600, 0.02),
	);

const honks = (count: number): Cue =>
	Array.from({ length: count }, (_, k) => [
		tone("pulse", 392, k * 0.3, 0.22, 0.07),
		tone("pulse", 466, k * 0.3, 0.22, 0.06),
		hiss(k * 0.3, 0.2, 0.03, "lowpass", 900),
	]).flat();

// What sounds, for how long, how fast the lights flash and what Yap
// shouts over it.
type Pattern = {
	readonly cue: Cue;
	readonly length: number;
	readonly blink: number;
	readonly shout: string;
};

const PATTERNS: readonly Pattern[] = [
	{ cue: siren(2), length: 1.6, blink: 0.4, shout: "WEE-OO!" },
	{ cue: beeps(10), length: 1.2, blink: 0.12, shout: "BEEP BEEP!" },
	{ cue: whoops(3), length: 1.2, blink: 0.2, shout: "WHOOP!" },
	{ cue: honks(5), length: 1.5, blink: 0.3, shout: "HONK! HONK!" },
];

// The one more burst after the silence: a last sweep up and two beeps.
const BURST: Pattern = {
	cue: [tone("pulse25", 700, 0, 0.4, 0.09, 1400), ...later(0.45, beeps(2))],
	length: 0.75,
	blink: 0.15,
	shout: "BEEP!",
};

const ALARM = 0.5;
const QUIET = 0.9;

// When the patterns go quiet, when the burst comes, and when each pattern
// starts.
const SILENCE = PATTERNS.reduce((at, pattern) => at + pattern.length, ALARM);
const BURST_AT = SILENCE + QUIET;
const SCHEDULE: readonly { at: number; pattern: Pattern }[] = [
	...PATTERNS.map((pattern, k) => ({
		at: PATTERNS.slice(0, k).reduce((at, p) => at + p.length, ALARM),
		pattern,
	})),
	{ at: BURST_AT, pattern: BURST },
];
const DONE = BURST_AT + BURST.length;
const BACK = DONE + 0.5;
const END = BACK + 0.6;
const SHOUT_RISE = 40;

export const alarm = (host: AnticHost): Antic => {
	const m = host.mover;
	let walked = 0;
	let t = 0;
	let lit = false;

	return {
		update(dt) {
			if (t === 0) {
				walked += dt;
				const walk = makeRoom(host, HALF, walked);
				if (walk !== undefined) return walk;
				host.disguise(CAR);
				host.say(SAID);
			}
			const before = t;
			t += dt;
			const playing = SCHEDULE.find(
				({ at, pattern }) => t >= at && t < at + pattern.length,
			);
			const was = lit;
			lit =
				playing !== undefined &&
				Math.floor((t - playing.at) / playing.pattern.blink) % 2 === 0;
			if (playing !== undefined && passed(before, t, playing.at)) {
				host.cue(playing.pattern.cue);
				const [x, y] = host.place([0, -18]);
				host.mess.shout(playing.pattern.shout, x, y - SHOUT_RISE);
			}
			if (lit !== was && playing !== undefined) {
				// Each flash jolts the car and swaps its glow red and orange.
				host.feel(lit ? "angry" : "working", 1);
				host.stretch(0.04);
				host.shake = Math.max(host.shake, 1.2);
				host.lean = m.facing * (lit ? 0.04 : -0.04);
			}
			if (playing === undefined) host.lean *= Math.exp(-12 * dt);
			if (passed(before, t, SILENCE)) host.feel("sad", QUIET);
			if (passed(before, t, DONE)) {
				host.lean = 0;
				host.say(AFTER);
			}
			if (passed(before, t, BACK)) host.disguise(undefined);
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (!lit) return;
			draw.poly("tip", ellipse(HEADLIGHT, 1.3, 1.4), HEADLIGHT);
			draw.poly("tip", box(-15.6, -8, -14.2, -5.6), INDICATOR);
		},
		stop() {},
	};
};
