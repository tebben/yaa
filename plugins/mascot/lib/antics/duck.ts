// A rubber duck: Yap holds one up to the pointer and squeaks it in your face
// until you explain your code to it, gets fed up waiting and throws it at
// the screen, which it cracks with a last squeak before it slides away.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, ease, lerp, type Point } from "../math.ts";
import { box, ellipse } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { drawParts, fixed, type Part } from "./items.ts";
import { SNICKER, TOSS } from "./noises.ts";

const SAID = {
	duck: [
		"Explain it to HIM.",
		"Rubber duck debugging. Go on. Talk.",
		"Meet Gerald. Senior engineer.",
		"Tell the duck what you broke.",
		"Say it out loud. Hear how dumb it sounds.",
		"The duck will see you now.",
		"Walk him through it. Slowly.",
		"He's billing by the hour.",
	],
	squeeze: [
		"SQUEAK means 'why'.",
		"He's not impressed either.",
		"Louder. He can't hear bad code.",
		"Gerald says: skill issue.",
		"He wants to know who approved this.",
		"Even the duck gets it. Do you?",
		"He says use a for loop.",
		"That's duck for 'revert it'.",
	],
	fedUp: [
		"Talk to him YOURSELF.",
		"Fine. You deal with him.",
		"Gerald, attack!",
		"He's yours now.",
		"Catch, genius!",
		"Duck and cover!",
		"He quits. So do I.",
	],
};

// The squeezes: three, a line, four quick ones and a long squeal, as
// [start, length].
const SQUEEZES: readonly (readonly [number, number])[] = [
	[0.7, 0.18],
	[1.15, 0.18],
	[1.6, 0.18],
	[2.7, 0.14],
	[3, 0.14],
	[3.3, 0.14],
	[3.6, 0.14],
	[4.3, 0.55],
];
const SQUEEZE_SAID = 2;
const LONG = 4.3;
// Fed up: the wind-up over its head, the throw, and when the duck hits.
const FED_UP = 5.1;
const THROW = 5.7;
const HITS = THROW + 0.5;
const SNICKER_AT = 6.7;
const END = 7.3;

// A yellow rubber duck, about 10 pixels long, its beak to the front, flat
// on its bottom. `squash` 0 to 1 squeezes it down and out.
const duckParts = (squash: number): Part[] => {
	const bottom = 3.4;
	const shape = (points: readonly Point[]): Point[] =>
		points.map(
			([x, y]): Point => [
				x * (1 + 0.3 * squash),
				bottom + (y - bottom) * (1 - 0.4 * squash),
			],
		);
	return [
		{
			material: "yellow",
			points: shape([
				[-3.6, 0.2],
				[-4.8, -1.4],
				[-2.6, -0.4],
			]),
		},
		{ material: "yellow", points: shape(ellipse([-0.4, 1.2], 3.6, 2.2)) },
		{ material: "yellow", points: shape(ellipse([1.6, -1.8], 2, 1.8)) },
		{
			material: "orange",
			points: shape([
				[3.2, -2.1],
				[5.2, -1.6],
				[3.3, -0.8],
			]),
		},
		{ material: "void", points: shape(box(2, -2.9, 2.8, -2.1)) },
	];
};

const DUCK = fixed(duckParts(0));

// A squeeze: air rushing through the reed, the pitch going up as it is
// squeezed and down as it fills again.
const squeak = (pitch: number, length: number): Cue => [
	tone("pulse25", pitch, 0, length * 0.55, 0.16, pitch * 1.5, 0.05),
	tone("pulse25", pitch * 1.5, length * 0.5, length * 0.6, 0.13, pitch, 0.05),
	hiss(0, length, 0.06, "bandpass", pitch * 2),
];

// How far the duck is squeezed `t` seconds in, 0 to 1.
const squashAt = (t: number) => {
	for (const [start, length] of SQUEEZES)
		if (t >= start && t < start + length)
			return Math.sin((Math.PI * (t - start)) / length);
	return 0;
};

export const duck = (host: AnticHost): Antic => {
	const m = host.mover;
	const w = host.world.width;
	const h = host.world.floor;
	// At you, or at the middle of the window without a pointer.
	m.facing = (host.pointer?.[0] ?? w / 2) < m.x ? -1 : 1;
	// Thrown where the pointer is, or somewhere in the middle without one,
	// never so near the window's edges that the cracks fall off it.
	const target: Point =
		host.pointer === undefined
			? [
					between(host.random, w * 0.25, w * 0.75),
					between(host.random, h * 0.2, h * 0.55),
				]
			: [
					clamp(host.pointer[0], w * 0.15, w * 0.85),
					clamp(host.pointer[1], h * 0.15, h * 0.6),
				];
	let t = 0;
	let held = true;
	host.say(SAID.duck);
	host.feel("happy", FED_UP);

	// Held out in front, jabbed at you with each squeeze; wound up over
	// Yap's head to throw.
	const at = (): Point => {
		const [x, y] = host.shape.hand;
		const present: Point = [x + 2 + squashAt(t) * 1.5, y - 2];
		const wind = ease(clamp((t - FED_UP) / (THROW - FED_UP), 0, 1));
		return [lerp(present[0], -3, wind), lerp(present[1], -20, wind)];
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			for (const [k, [start, length]] of SQUEEZES.entries()) {
				if (!crossed(start)) continue;
				host.cue(squeak(900 + (k % 3) * 120, length));
				host.stretch(-0.05);
			}
			if (crossed(SQUEEZE_SAID)) host.say(SAID.squeeze);
			if (crossed(LONG)) {
				const [x, y] = host.place([0, -36]);
				host.mess.shout("SQUEEEAK!", x, Math.max(2, y));
				host.shake = Math.max(host.shake, 2);
			}
			if (crossed(FED_UP)) {
				host.say(SAID.fedUp);
				host.feel("angry", 2);
			}
			if (t > FED_UP && t < THROW)
				host.lean = -0.3 * m.facing * ease((t - FED_UP) / (THROW - FED_UP));
			if (crossed(THROW) && held) {
				held = false;
				host.lean = 0;
				host.mess.atScreen(DUCK, host.place(at()), target);
				host.cue(TOSS);
				host.stretch(0.25);
			}
			// The glass cracks with a clonk; the duck squeaks as it hits.
			if (crossed(HITS)) host.cue(squeak(1300, 0.4));
			if (crossed(SNICKER_AT)) {
				host.cue(SNICKER);
				host.feel("happy", 1);
			}
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (held) drawParts(draw, duckParts(squashAt(t)), at(), 0);
		},
		stop() {
			if (!held) return;
			held = false;
			host.mess.toss(DUCK, host.place(at()), 0, -40, 6);
		},
	};
};
