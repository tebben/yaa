// Marking territory: Yap walks to the nearer end of the panel it stands on,
// or of the window, sniffs about, lifts a leg like a dog and pees a yellow
// arc into a puddle, which it leaves as litter. Then it turns its back on it
// and kicks dust over it, very pleased with itself.
import { NO_INPUT } from "../controller.ts";
import { clamp, ease, lerp, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { box, capsule } from "../shapes.ts";
import { surfaceBelow } from "../world.ts";
import { type Antic, type AnticHost, passed, type Step } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { fixed, type Part } from "./items.ts";
import { SNICKER } from "./noises.ts";

const SAID = {
	sniff: [
		"Hmm. Smells unclaimed.",
		"Nobody owns this spot.",
		"Perfect.",
		"This'll do.",
		"Sniff sniff. Yep.",
	],
	pee: [
		"Ahhh.",
		"Don't look.",
		"Hydration pays off.",
		"Privacy, please.",
		"Been holding that since the standup.",
		"Code review comment.",
	],
	smug: [
		"Mine now.",
		"This panel is mine.",
		"Marked. Deal with it.",
		"Claimed, like your Jira tickets.",
		"Don't step in it.",
		"Ownership: transferred.",
		"Git blame says: me.",
		"Watermarked.",
		"Copyleft.",
	],
};

// A puddle, flat on what it lies on.
const PUDDLE_PARTS: readonly Part[] = [
	{
		material: "yellow",
		points: [
			[-5.5, 1.6],
			[-4, 0.7],
			[-1, 0.4],
			[3, 0.5],
			[5.5, 1.2],
			[4.5, 2],
			[-4.5, 2],
		],
	},
	{ material: "paper", points: box(-2, 0.8, 0, 1.2) },
];
const PUDDLE = fixed(PUDDLE_PARTS);

const SNIFF: Cue = [0, 0.14, 0.28].map((at) =>
	hiss(at, 0.08, 0.06, "highpass", 2600),
);

// A steady trickle, with the odd tinkle of a drop.
const PEE_TIME = 2.8;
const TRICKLE: Cue = [
	hiss(0, PEE_TIME, 0.06, "bandpass", 2300, 1500),
	...Array.from({ length: 14 }, (_, k) =>
		tone("triangle", 1700 + ((k * 373) % 900), 0.15 + k * 0.18, 0.06, 0.03),
	),
];

const SCUFF: Cue = [hiss(0, 0.14, 0.08, "lowpass", 1000, 300)];

// How far from the end Yap stops, and how far ahead of it the puddle is.
const CLEAR = 18;
const AHEAD = 8;
const WALK_TIME = 3;
// After Yap gets there: the sniffing, the leg up, the stream, the leg
// down, three kicks, the end.
const LIFT = 1;
const PEE = 1.3;
const DOWN = PEE + PEE_TIME + 0.3;
const KICKS = [4.7, 5, 5.3] as const;
const END = 6.4;
// Where the stream comes from, and the raised hind leg, in form space.
const SPOUT: Point = [1.5, -3.5];
const HIP: Point = [-2.4, -2.6];
const KNEE_UP: Point = [-6.5, -6];

export const territory = (host: AnticHost): Antic => {
	const m = host.mover;
	const { world } = host;
	// The ends of what Yap stands on: its panel, or the window.
	const panel = world.platforms.find(
		(p) => p.y === m.y && m.y < world.floor && m.x > p.x1 && m.x < p.x2,
	);
	const [left, right] = panel ? [panel.x1, panel.x2] : [0, world.width];
	const side: 1 | -1 = m.x - left < right - m.x ? -1 : 1;
	const goal =
		right - left < CLEAR * 2
			? m.x
			: clamp(
					side < 0 ? left + CLEAR : right - CLEAR,
					CLEAR,
					world.width - CLEAR,
				);
	let walked = 0;
	// Seconds since Yap got there, and where the puddle goes.
	let s: number | undefined;
	let puddle: Point = [m.x, m.y];
	let tossed = false;

	const arrive = () => {
		s = 0;
		m.facing = side;
		const x = clamp(m.x + side * AHEAD, left + 6, right - 6);
		puddle = [x, surfaceBelow(world, x, m.y)];
		host.say(SAID.sniff);
	};

	const walk = (dt: number): Step => {
		walked += dt;
		if (Math.abs(goal - m.x) < 1.5 || walked > WALK_TIME) {
			if (m.grounded && Math.abs(m.vx) < 1) arrive();
			return { input: NO_INPUT };
		}
		return { input: { ...NO_INPUT, x: goal > m.x ? 1 : -1 }, pace: 0.8 };
	};

	const leave = () => {
		if (tossed) return;
		tossed = true;
		host.mess.toss(PUDDLE, [puddle[0], puddle[1] - 1], 0, 0, 0);
	};

	const peeing = (at: number) => at > PEE && at < PEE + PEE_TIME;

	// Lying, litter is drawn 1.4 higher than its middle; so is this, so the
	// puddle does not jump when it turns into litter.
	const growing = (k: number): Polygon[] =>
		PUDDLE_PARTS.map(({ material, points }) => ({
			material,
			points: points.map(
				([x, y]): Point => [puddle[0] + x * k, puddle[1] - 2.4 + y],
			),
		}));

	// An arc of drops from Yap to the puddle, running along it.
	const stream = (at: number): Polygon[] => {
		const [x0, y0] = host.place(SPOUT);
		const [x1, y1] = [puddle[0], puddle[1] - 1];
		const height = 5 + Math.sin(at * 9) * 1.2;
		const polygons: Polygon[] = [];
		for (let k = 0; k <= 12; k++) {
			if ((k + Math.floor(at * 20)) % 4 === 0) continue;
			const q = k / 12;
			const x = lerp(x0, x1, q);
			const y = lerp(y0, y1, q) - height * 4 * q * (1 - q);
			polygons.push({
				material: "yellow",
				points: box(x - 0.6, y - 0.6, x + 0.6, y + 0.6),
			});
		}
		return polygons;
	};

	return {
		update(dt) {
			if (s === undefined) return walk(dt);
			const before = s;
			s += dt;
			const now = s;
			const crossed = (at: number) => passed(before, now, at);
			if (crossed(0.1)) host.cue(SNIFF);
			if (now < LIFT)
				// Nose down, bobbing as it sniffs.
				host.lean = m.facing * (0.12 + Math.abs(Math.sin(now * 14)) * 0.06);
			if (crossed(LIFT)) {
				host.lean = -0.1 * m.facing;
				host.stretch(0.12);
			}
			if (crossed(PEE)) {
				host.cue(TRICKLE);
				host.say(SAID.pee);
				host.feel("happy", PEE_TIME + 3);
			}
			if (peeing(now) && Math.floor(now * 6) !== Math.floor(before * 6))
				host.particles.push(...dust(host.random, puddle[0], puddle[1], 1));
			if (crossed(PEE + PEE_TIME)) {
				leave();
				host.stretch(-0.1);
			}
			if (crossed(DOWN)) {
				host.lean = 0;
				m.facing = side > 0 ? -1 : 1;
			}
			for (const kick of KICKS) {
				if (!crossed(kick)) continue;
				host.cue(SCUFF);
				host.stretch(0.08);
				host.particles.push(...dust(host.random, puddle[0], puddle[1], 6));
			}
			if (crossed(KICKS[0])) host.say(SAID.smug);
			if (crossed(END - 0.5)) host.cue(SNICKER);
			return now < END ? { input: NO_INPUT } : undefined;
		},
		draw(draw) {
			const now = s;
			if (now === undefined) return;
			if (now > LIFT && now < DOWN) {
				const up = ease(clamp((now - LIFT) / 0.25, 0, 1));
				const knee: Point = [
					lerp(HIP[0], KNEE_UP[0], up),
					lerp(HIP[1] + 2, KNEE_UP[1], up),
				];
				draw.poly("limb", capsule(HIP, knee, 1.15), HIP);
				return;
			}
			if (KICKS.some((kick) => now > kick && now < kick + 0.15))
				draw.poly("limb", capsule(HIP, [-6.5, -1.5], 1.15), HIP);
		},
		scenery() {
			if (s === undefined || s < PEE || tossed) return [];
			const k = clamp((s - PEE - 0.2) / PEE_TIME, 0.15, 1);
			return [...growing(k), ...(peeing(s) ? stream(s) : [])];
		},
		stop() {
			if (s !== undefined && s > PEE) leave();
		},
	};
};
