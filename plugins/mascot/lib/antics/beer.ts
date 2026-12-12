// A beer: Yap cracks a can, chugs it with its head back, crushes it, burps,
// and throws the can at the screen, on the ground, or YEETs it out of the
// window.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, ease, lerp, oneOf, type Point } from "../math.ts";
import { drops } from "../particles.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { CAN, CRUSHED_CAN, hold, type Thing } from "./items.ts";
import { BURP, CRUSH, GULP, PSSHT, TOSS, YEET } from "./noises.ts";

const SAID = {
	beer: [
		"Hold my beer.",
		"Cheers!",
		"It's five o'clock somewhere.",
		"Hydration is important.",
		"One for the road.",
		"Debugging fluid.",
		"Code review juice.",
		"Don't mind if I do.",
		"Liquid courage for this codebase.",
	],
	burp: [
		"BUUURP.",
		"Excuse you.",
		"Better out than in.",
		"Pardon my goo.",
		"That one had a stack trace.",
		"Ahh, refreshing.",
	],
	atScreen: [
		"Heads up!",
		"Catch!",
		"Think fast!",
		"Incoming!",
		"Screen saver!",
		"Oops. Butterfingers.",
		"Nice screen. Was.",
	],
	onGround: [
		"Someone will pick it up.",
		"Bin? Never heard of it.",
		"That's the janitor's job.",
		"Decoration.",
		"Leaving it for the next sprint.",
		"Technical debt. Literally.",
	],
};

const OPEN = 0.6;
const LIFT = [0.9, 1.3] as const;
const LOWER = [3.2, 3.5] as const;
const CRUSH_AT = 3.6;
const BURP_AT = 3.9;
// The throw, and for a YEET the wind-up before it.
const WIND = 4.5;
const THROW = 4.9;
const END = 5.8;
// How far the can turns to drink, and how far its middle is from its top.
const TIPPED = 2.1;
const CAN_HALF = 3.4;

type Throw = "screen" | "ground" | "yeet";

export const beer = (host: AnticHost): Antic => {
	const how = oneOf<Throw>(host.random, ["screen", "ground", "yeet"]);
	const m = host.mover;
	// Facing the middle, so the can has room to go.
	m.facing = m.x < host.world.width / 2 ? 1 : -1;
	let t = 0;
	let thing: Thing | undefined = CAN;
	let lift = 0;
	host.say(SAID.beer);
	host.feel("happy", 4);

	// Drinking, the can's top is at the mouth and its body tipped up and
	// forward, clear of the eyes.
	const at = (k: number): Point => {
		const { hand, mouth } = host.shape;
		const drinking: Point = [
			mouth[0] + Math.sin(TIPPED) * CAN_HALF,
			mouth[1] + Math.cos(TIPPED) * CAN_HALF,
		];
		return [lerp(hand[0], drinking[0], k), lerp(hand[1], drinking[1], k)];
	};

	const letGo = () => {
		const held = thing;
		if (held === undefined) return;
		thing = undefined;
		const from = host.place(at(lift));
		switch (how) {
			case "screen": {
				const w = host.world.width;
				const h = host.world.floor;
				host.mess.atScreen(held, from, [
					between(host.random, w * 0.25, w * 0.75),
					between(host.random, h * 0.2, h * 0.55),
				]);
				host.say(SAID.atScreen);
				host.cue(TOSS);
				break;
			}
			case "ground":
				host.mess.toss(
					held,
					from,
					m.facing * between(host.random, 50, 110),
					-between(host.random, 110, 170),
					m.facing * 9,
				);
				host.say(SAID.onGround);
				host.cue(TOSS);
				break;
			case "yeet":
				host.mess.toss(
					held,
					from,
					m.facing * between(host.random, 520, 640),
					-between(host.random, 200, 260),
					m.facing * 30,
				);
				host.mess.shout("YEET!", from[0], from[1] - 14);
				host.cue(YEET);
				host.shake = Math.max(host.shake, 3);
				host.stretch(0.3);
				break;
		}
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			if (crossed(OPEN)) {
				host.cue(PSSHT);
				const [x, y] = host.place(at(0));
				host.particles.push(
					...drops(host.random, x, y - 3, 5, { x: [-25, 25], y: [-90, -40] }),
				);
			}
			lift =
				t < LIFT[0]
					? 0
					: t < LIFT[1]
						? ease((t - LIFT[0]) / (LIFT[1] - LIFT[0]))
						: t < LOWER[0]
							? 1
							: 1 - ease(clamp((t - LOWER[0]) / (LOWER[1] - LOWER[0]), 0, 1));
			host.lean = -0.25 * lift * m.facing;
			// A gulp every so often while the can is up.
			if (
				t > LIFT[1] &&
				t < LOWER[0] &&
				Math.floor(t / 0.42) !== Math.floor(before / 0.42)
			) {
				host.cue(GULP);
				host.stretch(0.06);
			}
			if (crossed(CRUSH_AT) && thing !== undefined) {
				thing = CRUSHED_CAN;
				host.cue(CRUSH);
				host.stretch(-0.12);
			}
			if (crossed(BURP_AT)) {
				host.say(SAID.burp);
				host.cue(BURP);
				host.shake = Math.max(host.shake, 1.6);
				host.stretch(0.18);
			}
			if (how === "yeet" && t > WIND && t < THROW)
				host.lean = 0.3 * m.facing * ease((t - WIND) / (THROW - WIND));
			if (crossed(THROW)) {
				host.lean = 0;
				letGo();
			}
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			// Tipped up to drink, its top to the mouth.
			if (thing !== undefined) hold(draw, thing, at(lift), -TIPPED * lift);
		},
		stop() {
			if (thing === undefined) return;
			host.mess.toss(thing, host.place(at(lift)), 0, -40, 6);
			thing = undefined;
		},
	};
};
