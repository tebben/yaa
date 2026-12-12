// A stand-up set: Yap pulls out a mic, taps it, turns to the pointer and
// roasts you twice, each with a rimshot and a canned laugh, says goodnight,
// drops the mic with a thud and a squeal of feedback, and struts off.
import { NO_INPUT } from "../controller.ts";
import { ROASTS } from "../lines.ts";
import { oneOf, type Point } from "../math.ts";
import { box, ellipse } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { fixed, hold } from "./items.ts";
import { roastTime } from "./roast.ts";

const SAID = {
	open: [
		"Is this thing on?",
		"Testing. Testing. Ugh.",
		"Hello, I'm Yap. Tough crowd.",
		"Thank you, thank you. Sit down.",
		"Great to be here. Not really.",
		"Two drinks minimum. Let's go.",
	],
	close: [
		"Goodnight! You've been terrible.",
		"I'm here all week.",
		"Tip your agents.",
		"That's my time. Yours ran out ages ago.",
		"No encore. Go fix your build.",
		"You've been a terrible crowd.",
	],
};

// The tap on the mic, then the roasts, all told within ROAST_BUDGET seconds
// so the set stays short; the goodnight, the drop and the strut off after.
const TAPS = 0.3;
const FIRST = 1;
const ROAST_BUDGET = 8.6;
const DROP = 0.9;
const THUD_AT = DROP + 0.18;
const STRUT = 1.6;
const STRUT_FOR = 1.2;
// How near the window's side the strut stops.
const OFF = 12;
// How long before a roast's end the drum hits.
const RIMSHOT_AT = 0.7;

// A handheld mic, its head to the front: a plastic handle, a red ring and a
// round metal head.
const MIC = fixed([
	{ material: "plastic", points: box(-4, -0.7, 0.8, 0.7) },
	{ material: "red", points: box(0.4, -0.9, 1, 0.9) },
	{ material: "metal", points: ellipse([2.2, 0], 1.6, 1.6) },
]);
// How far the mic's head is from its middle, and how it is turned in the
// hand: head up and back to the mouth, handle down and forward.
const HEAD = 2.2;
const MIC_TURN = Math.atan2(-5.5, -2);

// Two taps on the mic and a little feedback.
const TAP: Cue = [
	tone("sine", 90, 0, 0.08, 0.18),
	hiss(0, 0.06, 0.08, "lowpass", 800),
	tone("sine", 90, 0.25, 0.08, 0.18),
	hiss(0.25, 0.06, 0.08, "lowpass", 800),
	tone("sine", 2600, 0.45, 0.35, 0.05, 2900),
];

// Ba-dum-tss: two drums and a cymbal.
const RIMSHOT: Cue = [
	tone("sine", 200, 0, 0.12, 0.2, 120),
	hiss(0, 0.08, 0.1, "bandpass", 1800),
	tone("sine", 150, 0.16, 0.14, 0.22, 90),
	hiss(0.16, 0.08, 0.1, "bandpass", 1600),
	hiss(0.34, 0.9, 0.12, "highpass", 6000, 9000),
	tone("triangle", 5200, 0.34, 0.3, 0.02),
];

// A canned laugh: a murmur of a crowd and four voices going ha-ha-ha, each
// at its own pitch and pace, dying down.
const LAUGH: Cue = [
	hiss(0.3, 1.3, 0.05, "bandpass", 1100, 700),
	...[0, 1, 2, 3].flatMap((voice) =>
		Array.from({ length: 6 }, (_, k) =>
			tone(
				"pulse25",
				260 + voice * 55 - k * 6,
				0.3 + voice * 0.05 + k * (0.15 + voice * 0.02),
				0.08,
				0.04 * (1 - k / 8),
				undefined,
				0.04,
			),
		),
	),
];

// The mic hitting the floor, and the feedback howling after.
const MIC_DROP: Cue = [
	tone("sine", 80, 0, 0.35, 0.28, 35),
	hiss(0, 0.3, 0.18, "lowpass", 900, 150),
	tone("sine", 2400, 0.05, 1.4, 0.09, 3000, 0.01),
	tone("sine", 3600, 0.2, 1, 0.04, 3900),
];

// Two roasts that together fit the budget.
const pickRoasts = (host: AnticHost): readonly [string, string] => {
	const shortest = Math.min(...ROASTS.map(roastTime));
	const first = oneOf(
		host.random,
		ROASTS.filter((line) => roastTime(line) <= ROAST_BUDGET - shortest),
	);
	const second = oneOf(
		host.random,
		ROASTS.filter(
			(line) =>
				line !== first && roastTime(line) <= ROAST_BUDGET - roastTime(first),
		),
	);
	return [first, second];
};

export const standup = (host: AnticHost): Antic => {
	const m = host.mover;
	const w = host.world.width;
	m.facing = (host.pointer?.[0] ?? w / 2) < m.x ? -1 : 1;
	const roasts = pickRoasts(host);
	// When each roast starts, and the goodnight after them.
	const starts = [FIRST, FIRST + roastTime(roasts[0])] as const;
	const close = starts[1] + roastTime(roasts[1]);
	const end = close + STRUT + STRUT_FOR;
	// Off the way with more room.
	const away: 1 | -1 = m.x < w / 2 ? 1 : -1;
	let t = 0;
	let held = true;
	host.say(SAID.open);
	host.feel("happy", FIRST);

	// The mic's middle and turn, its head just in front of the mouth and its
	// handle down to the hand.
	const grip = (): { at: Point; angle: number } => {
		const [mx, my] = host.shape.mouth;
		const head: Point = [mx + 2.5, my + 0.5];
		return {
			at: [
				head[0] - Math.cos(MIC_TURN) * HEAD,
				head[1] - Math.sin(MIC_TURN) * HEAD,
			],
			angle: MIC_TURN,
		};
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			if (crossed(TAPS)) host.cue(TAP);
			for (const [k, start] of starts.entries()) {
				const line = roasts[k] ?? "";
				const lasting = roastTime(line);
				if (crossed(start)) {
					host.say([line], lasting);
					host.feel("angry", lasting - RIMSHOT_AT);
				}
				if (crossed(start + lasting - RIMSHOT_AT)) {
					host.cue(RIMSHOT);
					host.cue(LAUGH);
					host.feel("happy", RIMSHOT_AT);
					host.stretch(0.08);
				}
			}
			if (crossed(close)) host.say(SAID.close);
			if (crossed(close + DROP) && held) {
				held = false;
				host.mess.toss(
					MIC,
					host.place(grip().at),
					m.facing * 10,
					20,
					m.facing * 3,
				);
				const [x, y] = host.place([0, -36]);
				host.mess.shout("MIC DROP!", x, Math.max(2, y));
			}
			if (crossed(close + THUD_AT)) {
				host.cue(MIC_DROP);
				host.shake = Math.max(host.shake, 4);
				host.flash = Math.max(host.flash, 0.25);
				host.feel("happy", STRUT + STRUT_FOR);
			}
			if (t < close + STRUT) return { input: NO_INPUT };
			// Smug, slow, back to you, stopping short of the window's side.
			const clear = away === 1 ? m.x < w - OFF : m.x > OFF;
			return t < end && clear
				? { input: { ...NO_INPUT, x: away }, pace: 0.6 }
				: undefined;
		},
		draw(draw) {
			if (!held) return;
			const { at, angle } = grip();
			hold(draw, MIC, at, angle);
		},
		stop() {
			if (!held) return;
			held = false;
			host.mess.toss(MIC, host.place(grip().at), 0, -40, 6);
		},
	};
};
