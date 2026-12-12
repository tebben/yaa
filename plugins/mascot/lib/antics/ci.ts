// Fake CI: Yap turns to the pointer and holds up a red BUILD FAILED sign over
// its head, a light flashing on it and an error buzzer going, until you have
// had a good look; then turns it round to JK LOL, snickers and gloats.
import { NO_INPUT } from "../controller.ts";
import { ellipse } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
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

const SAID = [
	"Gotcha.",
	"Your face though.",
	"Relax. It's green. Probably.",
	"You should've seen yourself.",
	"Made you look.",
	"Pranked. Again.",
	"Classic.",
	"Your heart rate just went to prod.",
	"Imagine if it was real. Oh wait, check.",
];

const FRONT: Face = {
	board: "red",
	rows: [
		{ text: "BUILD", size: 2, ink: "void" },
		{ text: "FAILED", size: 2, ink: "void" },
	],
};

const BACK: Face = {
	board: "leaf",
	rows: [
		{ text: "JK", size: 2, ink: "void" },
		{ text: "LOL", size: 2, ink: "void" },
	],
};

// Two harsh, slightly detuned blasts and a rasp.
const BUZZER: Cue = [0, 0.3].flatMap((at) => [
	tone("pulse", 110, at, 0.22, 0.09),
	tone("pulse25", 117, at, 0.22, 0.06),
	hiss(at, 0.22, 0.04, "bandpass", 900),
]);
const BUZZ_EVERY = 1.1;

// How long you get to notice: at least FIRST seconds, until the pointer has
// been still LOOK seconds, as when you stop to stare, or LAST at the latest.
const FIRST = 2.2;
const LOOK = 0.8;
const LAST = 6;
// From the turn: the snicker, the sign down, and the end.
const HOLD = 1.8;
const GLOAT = 0.3;
const AFTER = 2.6;
// How fast the light on top flashes.
const FLASH = 5;

export const ci = (host: AnticHost): Antic => {
	const m = host.mover;
	if (host.pointer !== undefined) m.facing = host.pointer[0] < m.x ? -1 : 1;
	let t = 0;
	let turned: number | undefined;
	host.feel("angry", LAST);

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			if (turned === undefined) {
				if (Math.floor(t / BUZZ_EVERY) !== Math.floor(before / BUZZ_EVERY))
					host.cue(BUZZER);
				if (crossed(0.05)) host.cue(BUZZER);
				if ((t > FIRST && host.pointerStill > LOOK) || t > LAST) {
					turned = t;
					host.cue(SWISH);
				}
				return { input: NO_INPUT };
			}
			const since = t - turned;
			const sinceBefore = before - turned;
			const after = (s: number) => passed(sinceBefore, since, s);
			if (after(TURN)) {
				host.cue(SNICKER);
				host.feel("happy", HOLD + AFTER);
			}
			if (after(HOLD + GLOAT)) host.say(SAID);
			return since < HOLD + AFTER ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			const down =
				turned === undefined ? Number.POSITIVE_INFINITY : turned + HOLD;
			const top = drawSign(
				draw,
				host,
				FRONT,
				BACK,
				upAt(t, 0, down),
				turned === undefined ? 0 : turnAt(t, turned),
			);
			// The alarm light, blinking until the joke is out.
			if (top === undefined || turned !== undefined) return;
			const lit = t > RAISE && Math.floor(t * FLASH) % 2 === 0;
			draw.poly(
				lit ? "tip" : "plastic",
				ellipse([top[0], top[1] - 2], 2, 2),
				top,
			);
		},
		stop() {},
	};
};
