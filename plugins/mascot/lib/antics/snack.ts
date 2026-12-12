// A snack: a sandwich, which turns out to have pickles, so Yap spits out the
// bite and throws the rest away, or a chocolate bar, eaten to the end and its
// wrapper thrown over Yap's shoulder. Both lie where they land.
import { NO_INPUT } from "../controller.ts";
import { LINES } from "../lines.ts";
import { between, lerp, oneOf, type Point } from "../math.ts";
import { drops, dust } from "../particles.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import {
	BITE,
	CHOCOLATE,
	hold,
	SANDWICH,
	type Thing,
	WRAPPER,
} from "./items.ts";
import { CRUSH, MUNCH, SPIT, TOSS } from "./noises.ts";

const SAID = {
	sandwich: [
		"Lunch.",
		"Snack o'clock.",
		"A blob's gotta eat.",
		"Crumbs on your keyboard? Mine.",
		"Feeding time.",
		"Calories don't count in code.",
	],
	yuck: [
		"Ew. Pickles.",
		"Who made this?",
		"Bleh.",
		"Pineapple? Seriously?",
		"Tastes like legacy code.",
		"Gross. Like your variable names.",
		"Expired in 2019.",
	],
	chocolate: [
		"Mine.",
		"No, you can't have some.",
		"Sugar rush incoming.",
		"Emotional support chocolate.",
		"Chocolate fixes everything.",
		"Don't look at me like that.",
	],
};

// When the bites are taken, and how long the snack stays at the mouth.
const BITES = [0.9, 1.6, 2.3, 3] as const;
const AT_MOUTH = 0.35;
// The sandwich: the face, the spit and the throw.
const YUCK = 2.5;
const SPIT_AT = 3.1;
// The chocolate: the wrapper crumpled, then thrown.
const CRUMPLE = 3.5;
const THROW = 4;
const END = 5;

export const snack = (host: AnticHost): Antic => {
	const food = oneOf<"sandwich" | "chocolate">(host.random, [
		"sandwich",
		"chocolate",
	]);
	// The sandwich gets two bites before the pickles show.
	const bites = food === "sandwich" ? BITES.slice(0, 2) : BITES;
	let t = 0;
	let thing: Thing | undefined = food === "sandwich" ? SANDWICH : CHOCOLATE;
	let left = 1;
	host.say(food === "sandwich" ? SAID.sandwich : SAID.chocolate);
	host.feel("happy", 3);

	const lift = () =>
		bites.some((bite) => t > bite - 0.15 && t < bite + AT_MOUTH) ? 1 : 0;
	const at = (k: number): Point => {
		const { hand, mouth } = host.shape;
		return [lerp(hand[0], mouth[0] + 2, k), lerp(hand[1], mouth[1], k)];
	};

	const bite = () => {
		left -= 1 / BITES.length;
		host.cue(MUNCH);
		host.stretch(0.07);
		const [x, y] = host.place(host.shape.mouth);
		host.particles.push(...dust(host.random, x, y + 2, 3));
	};

	const spit = () => {
		const m = host.mover;
		const from = host.place(host.shape.mouth);
		host.mess.toss(
			BITE,
			from,
			m.facing * between(host.random, 120, 170),
			-70,
			12,
		);
		host.particles.push(
			...drops(host.random, from[0], from[1], 4, {
				x: m.facing > 0 ? [60, 140] : [-140, -60],
				y: [-60, -10],
			}),
		);
		host.cue(SPIT);
		host.stretch(-0.2);
		host.shake = Math.max(host.shake, 1.5);
	};

	const throwAway = () => {
		const held = thing;
		if (held === undefined) return;
		thing = undefined;
		const m = host.mover;
		// Over the shoulder, without a look.
		host.mess.toss(
			held,
			host.place(at(0)),
			-m.facing * between(host.random, 70, 120),
			-between(host.random, 150, 200),
			-m.facing * 10,
			left,
		);
		host.cue(TOSS);
		host.say(LINES.litter);
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			for (const at of bites) if (crossed(at)) bite();
			if (food === "sandwich") {
				if (crossed(YUCK)) {
					host.feel("sad", 2);
					host.say(SAID.yuck);
				}
				if (crossed(SPIT_AT)) spit();
			} else if (crossed(CRUMPLE)) {
				thing = WRAPPER;
				host.cue(CRUSH);
			}
			if (crossed(THROW)) throwAway();
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (thing !== undefined) hold(draw, thing, at(lift()), 0, left);
		},
		stop() {
			if (thing === undefined) return;
			host.mess.toss(thing, host.place(at(0)), 0, -40, 6, left);
			thing = undefined;
		},
	};
};
