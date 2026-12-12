// Bubblegum: Yap chews, then blows a pink bubble that grows bigger than its
// head, wobbling, its eyes going wide, until it pops all over its face.
// Then it spits the gum at the screen, where it sticks to the glass and
// slowly slides down, and snickers.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, lerp, type Point } from "../math.ts";
import { box, ellipse } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { fixed } from "./items.ts";
import { MUNCH, SNICKER, SPIT } from "./noises.ts";

const SAID = {
	chew: [
		"Want some? Too bad.",
		"Chewing loudly on purpose.",
		"Mmm. Minty.",
		"Found it under your desk.",
		"Gum: the original microservice.",
		"Smack smack smack.",
		"Fresh breath, fresh bugs.",
	],
	pop: [
		"Ugh. In my eyes.",
		"Nobody saw that.",
		"That was intentional.",
		"It's a feature.",
		"Pink is my colour now.",
		"Bubble burst. Like your startup.",
		"Scaled too fast.",
	],
	spit: [
		"Stick that in your backlog.",
		"Your screen needed decorating.",
		"Good luck scraping that off.",
		"Sticky note.",
		"Pinned to the top.",
		"Hot glue. Free of charge.",
		"Ptooey!",
	],
};

const GUM = fixed([
	{
		material: "pink",
		points: [
			[-1.8, -0.8],
			[-0.6, -1.7],
			[1, -1.4],
			[1.9, -0.2],
			[1.3, 1.4],
			[-0.2, 1.8],
			[-1.6, 1],
		],
	},
	{ material: "paper", points: box(-0.9, -1, -0.2, -0.4) },
]);

const POP: Cue = [
	hiss(0, 0.07, 0.25, "highpass", 1500),
	tone("sine", 900, 0, 0.06, 0.2, 180),
	hiss(0.02, 0.22, 0.08, "bandpass", 1200, 400),
];

// The rubbery squeak of a bubble stretching, under a steady breath.
const BLOW: Cue = [
	tone("sine", 150, 0, 2.9, 0.05, 520, 0.06),
	hiss(0, 2.9, 0.025, "bandpass", 900, 1800),
];

const CHEWS = [0.3, 0.65, 1, 1.35, 1.7, 2] as const;
const BLOW_AT = 2.3;
const POP_AT = 5.3;
const CLEAN = 6.7;
const SPIT_AT = 7.1;
const END = 8.2;
// How big the bubble gets, as a radius: wider than any form's head.
const BIGGEST = 13;
const SHOUT_RISE = 36;

// Splats of gum over the face, as offsets from its middle and radii.
const SPLATS: readonly (readonly [number, number, number, number])[] = [
	[0, 0, 4.2, 3],
	[-3.2, -1.8, 2, 1.6],
	[3, 2, 2.2, 1.4],
	[1.6, -3, 1.8, 1.2],
	[-2.4, 2.6, 1.4, 2.2],
];

export const gum = (host: AnticHost): Antic => {
	const m = host.mover;
	let t = 0;
	let spat = false;
	host.say(SAID.chew);
	host.feel("working", BLOW_AT);

	const size = () => clamp((t - BLOW_AT) / (POP_AT - BLOW_AT), 0, 1);
	// In front of the mouth, a little up, so it hangs over the face.
	const bubble = (): { at: Point; radius: number } => {
		const radius = lerp(1, BIGGEST, size() ** 1.4);
		const [x, y] = host.shape.mouth;
		return { at: [x + radius * 0.85, y - radius * 0.35], radius };
	};
	// The face's middle, where the eyes are.
	const face = (): Point => {
		const { eyes } = host.shape.face;
		const x =
			eyes.reduce((sum, [ex]) => sum + ex, 0) / Math.max(1, eyes.length);
		const y =
			eyes.reduce((sum, [, ey]) => sum + ey, 0) / Math.max(1, eyes.length);
		return [x, y + 1];
	};

	const pop = () => {
		host.cue(POP);
		host.shake = Math.max(host.shake, 4);
		host.flash = Math.max(host.flash, 0.2);
		host.stretch(-0.3);
		host.lean = 0;
		host.feel("dizzy", 1.2);
		const [x, y] = host.place([0, -16]);
		host.mess.shout("POP!", x, y - SHOUT_RISE);
		host.say(SAID.pop);
	};

	const spit = () => {
		spat = true;
		const w = host.world.width;
		const h = host.world.floor;
		host.mess.atScreen(
			GUM,
			host.place(host.shape.mouth),
			[
				between(host.random, w * 0.2, w * 0.8),
				between(host.random, h * 0.15, h * 0.5),
			],
			{ crack: false, stick: 4, slide: 0.15 },
		);
		host.cue(SPIT);
		host.stretch(-0.2);
		host.say(SAID.spit);
		host.feel("happy", 2);
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			for (const chew of CHEWS) {
				if (!crossed(chew)) continue;
				host.cue(MUNCH);
				host.stretch(0.05);
			}
			if (crossed(BLOW_AT)) host.cue(BLOW);
			if (t > BLOW_AT && t < POP_AT) {
				// Leaning back to blow, and wide-eyed then worried as it grows.
				host.lean = -0.12 * m.facing * size();
				host.feel(size() < 0.7 ? "idle" : "sad", 0.2);
			}
			if (crossed(POP_AT)) pop();
			if (crossed(CLEAN)) host.stretch(0.15);
			if (crossed(SPIT_AT)) spit();
			if (crossed(END - 0.6)) host.cue(SNICKER);
			return t < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			if (t > BLOW_AT && t < POP_AT) {
				const { at, radius } = bubble();
				const wobble = Math.sin(t * 13) * 0.07 * size();
				draw.poly(
					"pink",
					ellipse(at, radius * (1 + wobble), radius * (1 - wobble)),
					host.shape.mouth,
				);
				const shine: Point = [at[0] - radius * 0.4, at[1] - radius * 0.45];
				draw.poly(
					"paper",
					ellipse(
						shine,
						Math.max(0.6, radius * 0.18),
						Math.max(0.5, radius * 0.12),
					),
					host.shape.mouth,
				);
				return;
			}
			if (t > POP_AT && t < CLEAN) {
				// Fewer splats as Yap licks and wipes them off.
				const left = Math.ceil(
					SPLATS.length * (1 - (t - POP_AT) / (CLEAN - POP_AT)),
				);
				const [fx, fy] = face();
				for (const [dx, dy, rx, ry] of SPLATS.slice(0, left))
					draw.poly("pink", ellipse([fx + dx, fy + dy], rx, ry), [fx, fy]);
				return;
			}
			if (t < BLOW_AT || (t > CLEAN && !spat)) {
				// The wad, chewed with the mouth open, then ready to spit.
				const [x, y] = host.shape.mouth;
				draw.poly("pink", ellipse([x + 0.8, y], 1.2, 1), [x, y]);
			}
		},
		stop() {},
	};
};
