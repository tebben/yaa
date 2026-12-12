// git blame: Yap turns to the pointer, holds up a big sign over its head
// reading GIT BLAME: YOU to a dramatic dun dun DUNNN, jabbing a finger at
// you, sometimes turns it round to rub it in, then lowers it and gloats.
import { NO_INPUT } from "../controller.ts";
import type { Draw } from "../forms.ts";
import { clamp, oneOf, type Point } from "../math.ts";
import { capsule } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { asMusic, type Cue, hiss, midi, tone } from "./cue.ts";
import { SNICKER } from "./noises.ts";
import {
	drawSign,
	type Face,
	RAISE,
	SWISH,
	TURN,
	turnAt,
	upAt,
} from "./sign-board.ts";

const SAID = {
	intro: [
		"Let's see who wrote this.",
		"Running git blame...",
		"Who broke it? Let's find out.",
		"Investigating.",
		"The logs don't lie.",
		"I have the receipts.",
	],
	gloat: [
		"The history doesn't lie.",
		"Case closed.",
		"Don't blame the intern. Blame you.",
		"I'd rewrite history too, if I were you.",
		"Your name. Every line.",
		"Force push won't save you.",
		"I'm telling the team.",
		"Who approved this? Also you.",
		"It's in the commit log forever.",
		"Signed off by: you. Shame.",
	],
};

const FRONT: Face = {
	board: "paper",
	rows: [
		{ text: "GIT BLAME:", size: 1, ink: "void" },
		{ text: "YOU", size: 2, ink: "red" },
	],
};

// What the back says, when Yap turns it round.
const BACKS: readonly Face[] = [
	{
		board: "paper",
		rows: [
			{ text: "LINES", size: 1, ink: "void" },
			{ text: "1-9999", size: 2, ink: "red" },
		],
	},
	{
		board: "paper",
		rows: [
			{ text: "EVERY", size: 1, ink: "void" },
			{ text: "COMMIT", size: 2, ink: "red" },
		],
	},
	{
		board: "paper",
		rows: [
			{ text: "SINCE", size: 1, ink: "void" },
			{ text: "DAY 1", size: 2, ink: "red" },
		],
	},
	{
		board: "paper",
		rows: [
			{ text: "PROD OUTAGE:", size: 1, ink: "void" },
			{ text: "YOU", size: 2, ink: "red" },
		],
	},
];

// A note of the sting: a buzzy top over a heavy bass.
const dun = (note: number, at: number, length: number, loud: number): Cue => [
	tone("pulse", midi(note + 12), at, length, 0.07 * loud, undefined, 0.02),
	tone("triangle", midi(note), at, length, 0.16 * loud),
];

// Dun dun DUNNN, through the echo, the last one long, wobbling and crashing.
const STING: Cue = asMusic([
	...dun(50, 0, 0.18, 1),
	...dun(53, 0.3, 0.18, 1),
	...dun(49, 0.62, 1.3, 1.4),
	tone("pulse25", midi(73), 0.62, 1.1, 0.05, undefined, 0.05),
	hiss(0.62, 0.9, 0.07, "lowpass", 2600, 300),
]);
const DUNNN = 0.62;

// The back's reveal: one more DUN.
const REVEAL: Cue = asMusic([
	...dun(46, 0, 0.8, 1.2),
	hiss(0, 0.5, 0.05, "lowpass", 2000, 300),
]);

const UP = 1.4;
const TURN_AT = 3.9;
// When it comes down, with and without turning it round.
const DOWN_TURNED = 6;
const DOWN = 4.6;
const GLOAT = 0.3;
const SNICKER_AT = 1;
const AFTER = 2.8;

export const blame = (host: AnticHost): Antic => {
	const m = host.mover;
	if (host.pointer !== undefined) m.facing = host.pointer[0] < m.x ? -1 : 1;
	const back = host.random() < 0.65 ? oneOf(host.random, BACKS) : undefined;
	const down = back === undefined ? DOWN : DOWN_TURNED;
	const end = down + AFTER;
	let t = 0;
	host.say(SAID.intro, UP - 0.1);
	host.feel("angry", down + RAISE);

	// Where the pointer is from Yap's front shoulder, as an angle in form
	// space, kept in front of Yap; up and ahead without a pointer.
	const aim = (shoulder: Point) => {
		const pointer = host.pointer;
		if (pointer === undefined) return -0.5;
		const dx = (pointer[0] - m.x) * m.facing - shoulder[0];
		const dy = pointer[1] - m.y - shoulder[1];
		return clamp(Math.atan2(dy, dx), -1.3, 0.6);
	};

	// The front arm out at you, jabbing.
	const jab = (draw: Draw) => {
		const { hand } = host.shape;
		const shoulder: Point = [hand[0] - 3, hand[1] - 1];
		const angle = aim(shoulder);
		const reach = 6 + 1.4 * Math.max(0, Math.sin(t * 18));
		const dx = Math.cos(angle);
		const dy = Math.sin(angle);
		const fist: Point = [shoulder[0] + dx * reach, shoulder[1] + dy * reach];
		const finger: Point = [fist[0] + dx * 2.4, fist[1] + dy * 2.4];
		draw.poly("limb", capsule(shoulder, fist, 0.9), shoulder);
		draw.poly("limb", capsule(fist, finger, 0.5), shoulder);
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			if (crossed(UP)) host.cue(STING);
			if (crossed(UP + DUNNN)) host.shake = Math.max(host.shake, 2.5);
			if (back !== undefined) {
				if (crossed(TURN_AT)) host.cue(SWISH);
				if (crossed(TURN_AT + TURN)) {
					host.cue(REVEAL);
					host.shake = Math.max(host.shake, 1.5);
				}
			}
			if (crossed(down + GLOAT)) {
				host.say(SAID.gloat);
				host.feel("happy", AFTER);
			}
			if (crossed(down + SNICKER_AT)) host.cue(SNICKER);
			return t < end ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			const up = upAt(t, UP, down);
			drawSign(
				draw,
				host,
				FRONT,
				back ?? FRONT,
				up,
				back === undefined ? 0 : turnAt(t, TURN_AT),
			);
			if (up > 0.5) jab(draw);
		},
		stop() {},
	};
};
