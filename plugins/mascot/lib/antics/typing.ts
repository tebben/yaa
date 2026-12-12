// Fake typing: Yap walks up to the chat, or towards the middle without one,
// opens a tiny laptop and types for ages with "Yap is typing..." over its
// head and the keys clattering, stops, starts again harder, slams Enter, and
// then says nothing at all, or "k.".
import { type Input, NO_INPUT } from "../controller.ts";
import { between, clamp, oneOf, type Point, type Random } from "../math.ts";
import { dust } from "../particles.ts";
import { box } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { fixed, hold } from "./items.ts";
import { SNICKER } from "./noises.ts";

const SAID = {
	reply: [
		"Hold on. I have THOUGHTS.",
		"Oh, I'm replying to this.",
		"Let me write you a proper review.",
		"Brb, writing an essay.",
		"This deserves a long answer.",
		"Someone is wrong on the internet.",
		"Strap in.",
		"Drafting my response. All of it.",
	],
	// What it all came to; an empty line is nothing at all.
	payoff: ["", "", "", "k.", "nvm.", "lol", "ok.", "no.", "?", "same.", "meh."],
};

// How long Yap walks to get there at most.
const WALK = 2;
// From the laptop coming out: the knuckles, the typing, a stop to think,
// the typing again, harder, Enter, what it says and the laptop shut.
const KNUCKLES = 0.4;
const TYPE = 1;
const PAUSE = 4;
const RESUME = 5;
const ENTER = 7.6;
const PAYOFF = 8;
const SHUT = 8.8;
const END = 9.4;
// How often the dots change and a burst of keys clatters.
const DOT = 0.45;
const BURST = 0.3;

const TYPING = "Yap is typing";

const LID: Cue = [
	tone("triangle", 700, 0, 0.04, 0.05),
	hiss(0, 0.05, 0.05, "bandpass", 2500),
];

const KNUCKLE_CRACKS: Cue = [0, 0.09, 0.17, 0.32].map((at) =>
	hiss(at, 0.02, 0.1, "highpass", 4500),
);

// Enter, hit as hard as a key can be.
const SLAM: Cue = [
	tone("sine", 150, 0, 0.18, 0.22, 60),
	hiss(0, 0.09, 0.16, "bandpass", 1400),
	tone("pulse12", 1800, 0, 0.03, 0.05),
];

// A burst of keys over BURST seconds, `keys` of them, a space bar now and
// then; louder when Yap means it.
const clatter = (random: Random, keys: number, volume: number): Cue =>
	Array.from({ length: keys }, (_, k) => {
		const at = (k / keys) * BURST + between(random, 0, 0.03);
		return random() < 0.15
			? [hiss(at, 0.05, volume, "bandpass", 900)]
			: [
					hiss(at, 0.02, volume, "highpass", between(random, 3000, 5000)),
					tone("pulse12", between(random, 1400, 2200), at, 0.015, volume * 0.3),
				];
	}).flat();

// The laptop on Yap's hands: a thin base with its keys, and its lid up at
// the far edge, the screen glowing towards Yap. Shut, the lid lies flat on
// the base.
const OPEN_LAPTOP = fixed([
	{ material: "plastic", points: box(-4, 0, 4, 1.2) },
	{ material: "void", points: box(-3.4, -0.4, 2.6, 0) },
	{
		material: "metal",
		points: [
			[3.2, 0],
			[4.2, 0],
			[5.8, -6.5],
			[4.8, -6.5],
		],
	},
	{
		material: "tip",
		points: [
			[2.6, -0.3],
			[3.2, -0.3],
			[4.8, -6.2],
			[4.2, -6.2],
		],
	},
]);

const SHUT_LAPTOP = fixed([
	{ material: "plastic", points: box(-4, 0, 4, 1.2) },
	{ material: "metal", points: box(-4, -0.8, 4, 0) },
]);

// Where Yap goes to type: beside the chat, or somewhere in the middle.
const spot = (host: AnticHost): number => {
	const { chat, width } = host.world;
	const goal =
		chat === undefined
			? width / 2 + between(host.random, -0.15, 0.15) * width
			: clamp(host.mover.x, chat.x1 - 8, chat.x2 + 8);
	return clamp(goal, 10, width - 10);
};

export const typing = (host: AnticHost): Antic => {
	const m = host.mover;
	const goal = spot(host);
	const payoff = oneOf(host.random, SAID.payoff);
	let walked = 0;
	// Seconds since the laptop came out, once Yap got there.
	let t: number | undefined;
	host.say(SAID.reply);

	const walk = (dt: number): Input | undefined => {
		walked += dt;
		if (Math.abs(goal - m.x) >= 2 && walked < WALK)
			return { ...NO_INPUT, x: goal > m.x ? 1 : -1 };
		if (!m.grounded) return NO_INPUT;
		const chat = host.world.chat;
		if (chat !== undefined) m.facing = (chat.x1 + chat.x2) / 2 < m.x ? -1 : 1;
		return undefined;
	};

	const laptop = (): Point => {
		const [x, y] = host.shape.hand;
		return [x + 3, y + 1];
	};

	const typingNow = (s: number) =>
		(s > TYPE && s < PAUSE) || (s > RESUME && s < ENTER);

	return {
		update(dt) {
			if (t === undefined) {
				const going = walk(dt);
				if (going !== undefined) return { input: going };
				t = 0;
				host.cue(LID);
				host.feel("working", ENTER);
			}
			const before = t;
			t += dt;
			const now = t;
			const crossed = (s: number) => passed(before, now, s);
			if (crossed(KNUCKLES)) {
				host.cue(KNUCKLE_CRACKS);
				host.stretch(0.08);
			}
			if (typingNow(now)) {
				const hard = now > RESUME;
				const dots = Math.floor(now / DOT);
				if (
					dots !== Math.floor(before / DOT) ||
					crossed(TYPE) ||
					crossed(RESUME)
				)
					host.say([`${TYPING}${".".repeat(1 + (dots % 3))}`], DOT + 0.2);
				if (Math.floor(now / BURST) !== Math.floor(before / BURST)) {
					host.cue(clatter(host.random, hard ? 7 : 4, hard ? 0.1 : 0.06));
					host.stretch(hard ? -0.05 : -0.02);
				}
				host.lean = hard ? 0.1 * m.facing : 0;
				// Typing that hard, keys fly off.
				if (hard && host.random() < dt * 4) {
					const [x, y] = host.place(laptop());
					host.particles.push(...dust(host.random, x, y, 1));
				}
			} else if (now > PAUSE && now < RESUME) {
				// A stop to think, leaning back.
				host.lean = -0.12 * m.facing;
			} else host.lean = 0;
			if (crossed(ENTER)) {
				host.cue(SLAM);
				host.shake = Math.max(host.shake, 3);
				host.stretch(-0.15);
			}
			if (crossed(PAYOFF) && payoff !== "") host.say([payoff]);
			if (crossed(SHUT)) {
				host.cue(LID);
				host.cue(SNICKER);
				host.feel("happy", 1);
			}
			return now < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (t !== undefined)
				hold(draw, t < SHUT ? OPEN_LAPTOP : SHUT_LAPTOP, laptop(), 0);
		},
		stop() {
			if (t !== undefined)
				host.mess.toss(SHUT_LAPTOP, host.place(laptop()), 0, -40, 6);
		},
	};
};
