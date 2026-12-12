// A pop-up ad: Yap leaps up to the middle of the window and turns into a big
// pop-up window flashing YOU WON!!! and worse, its eyes looking out of the
// ad's picture. The close button runs from the pointer and hops about on its
// own, Yap snickering, until the ad closes itself and Yap drops back down.
import { NO_INPUT } from "../controller.ts";
import type { Draw, Form, Material } from "../forms.ts";
import {
	between,
	clamp,
	ease,
	item,
	lerp,
	oneOf,
	type Point,
} from "../math.ts";
import { dust } from "../particles.ts";
import { box, ellipse, outline } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { lettering, textSize } from "./lettering.ts";
import { BOING, SNICKER } from "./noises.ts";
import { letGo } from "./toys.ts";

const SAID = {
	ad: [
		"Sorry to interrupt your workflow.",
		"This antic is sponsored by Yap Premium.",
		"Disable your ad blocker, coward.",
		"Click the X. I dare you.",
		"Your agent can wait. This can't.",
		"We value your privacy. Ha.",
		"Congratulations, you are visitor 1,000,000!",
		"Subscribe to remove ads. Or don't.",
	],
	closed: [
		"Fine. Ad-free for 5 minutes.",
		"You'll see me again.",
		"Ad closed. Tracking cookie stays.",
		"Skip ad in 3... 2... fine.",
		"Thanks for your engagement metrics.",
		"Unsubscribed. For now.",
	],
};

// The window in form space: its bottom at Yap's feet, a title bar on top.
const LEFT = -34;
const RIGHT = 34;
const TOP = -46;
const BAR = -39;
// The ad's picture, with Yap's eyes in it, and the button to claim the prize.
const PICTURE = box(-31, -19, -13, -5);
const BUTTON = box(-6, -18, 31, -6);
const BUTTON_TEXT: Point = [12, -11.5];

// Square corners: one smoothing pass rounds a corner by a quarter of its
// sides, so each corner is cut half a pixel in, and the paper covers it.
const POPUP: Form = {
	label: "Pop-up ad",
	outline: outline(
		[
			[0, 0],
			[RIGHT - 0.5, 0],
			[RIGHT, -0.5],
			[RIGHT, TOP + 0.5],
			[RIGHT - 0.5, TOP],
			[LEFT + 0.5, TOP],
			[LEFT, TOP + 0.5],
			[LEFT, -0.5],
			[LEFT + 0.5, 0],
		],
		1,
	),
	face: {
		hollow: [-22, -12, 0, 0],
		rim: false,
		eyes: [
			[-24, -12],
			[-20, -12],
		],
	},
	feet: [],
	hand: [RIGHT + 1, -20],
	mouth: [-22, -8],
	extra(draw) {
		draw.poly("paper", box(LEFT, BAR, RIGHT, 0), [0, -20]);
		draw.poly("blue", box(LEFT, TOP, RIGHT, BAR), [0, -42]);
		for (const [k, material] of (["red", "yellow", "leaf"] as const).entries())
			draw.poly(material, ellipse([-31 + k * 3, -42.5], 1, 1), [0, -42]);
		draw.poly("void", PICTURE, [-22, -12]);
		draw.poly("red", BUTTON, BUTTON_TEXT);
	},
};

// What the ad flashes, a headline at a time.
const HEADLINES = [
	"YOU WON!!!",
	"HOT AGENTS\nIN YOUR AREA",
	"1 WEIRD\nTRICK",
	"FREE RAM!!!",
] as const;
const HEADLINE_TIME = 1.6;
const HEADLINE_Y = -29.5;

// Where the close button can be, by its middle: the top right corner first,
// then the other corners and edges, and once off the corner altogether.
const SPOTS: readonly Point[] = [
	[RIGHT - 3.5, -42.5],
	[LEFT + 3.5, -42.5],
	[0.5, -42.5],
	[RIGHT - 3.5, -3.5],
	[LEFT + 3.5, -3.5],
	[RIGHT - 3.5, -22.5],
	[LEFT + 3.5, -22.5],
	[0.5, -3.5],
	[RIGHT + 4.5, TOP - 3.5],
];
// How near the pointer may come to the close button before it hops, and how
// soon it can hop again.
const NEAR = 20;
const SKITTISH = 0.35;
const HOPS = ["NOPE!", "TOO SLOW!", "HA HA!", "MISSED!", "TRY AGAIN!"] as const;

const CROUCH = 0.3;
const UP = 0.85;
const CLOSE = 8;
// Longest it takes to fall back down.
const FALL = 2.5;
const HALF = RIGHT + 2;

// A ding, and a fanfare for the prize.
const POP: Cue = [
	tone("sine", 1319, 0, 0.18, 0.12),
	tone("sine", 1760, 0.09, 0.3, 0.12),
	...[523, 659, 784, 1047].map((freq, k) =>
		tone("pulse25", freq, 0.3 + k * 0.08, 0.1, 0.05),
	),
	tone("pulse25", 1319, 0.62, 0.3, 0.05, undefined, 0.03),
];
const SHUT: Cue = [
	tone("sine", 900, 0, 0.14, 0.1, 300),
	hiss(0, 0.1, 0.04, "bandpass", 2000),
];

// Text lines centred on `at`, each with whole-pixel edges, so no glyph
// doubles up a column.
const crisp = (text: string, [x, y]: Point, facing: 1 | -1) =>
	text.split("\n").flatMap((line, row, lines) => {
		const middle = y + (row - (lines.length - 1) / 2) * 8;
		return lettering(
			line,
			[x + (textSize(line).width % 2) / 2, middle],
			1,
			facing,
		);
	});

export const popup = (host: AnticHost): Antic => {
	const m = host.mover;
	const { world } = host;
	const from: Point = [m.x, m.y];
	// The middle of the window, the ad's top inside it.
	const goal: Point = [
		Math.round(clamp(world.width / 2, HALF, world.width - HALF)),
		Math.round(clamp(world.floor / 2 - TOP / 2, 2 - TOP, world.floor)),
	];
	const arc = Math.min(40, Math.abs(goal[1] - from[1]) * 0.3 + 16);
	let t = 0;
	let spot = 0;
	let hopIn = between(host.random, 0.8, 1.5);
	let shy = 0;
	m.facing = 1;
	host.stretch(0.3);

	// Whether the pointer is near the close button at spot `k`.
	const near = (k: number) => {
		const pointer = host.pointer;
		if (pointer === undefined) return false;
		const [x, y] = host.place(item(SPOTS, k));
		return Math.hypot(x - pointer[0], y - pointer[1]) < NEAR;
	};

	// The close button hops to another spot, away from the pointer.
	const hop = () => {
		const others = SPOTS.map((_, k) => k).filter((k) => k !== spot);
		const away = others.filter((k) => !near(k));
		spot = oneOf(host.random, away.length > 0 ? away : others);
		hopIn = between(host.random, 0.7, 1.5);
		shy = SKITTISH;
		host.cue(BOING);
		if (host.random() < 0.5) host.cue(SNICKER);
		// Under the ad, clear of what Yap says over it.
		if (host.mess.shouts.length === 0 && host.random() < 0.6)
			host.mess.shout(oneOf(host.random, HOPS), goal[0], goal[1] + 4);
	};

	const drawHeadline = (draw: Draw) => {
		const shown = t - UP;
		// A blink between headlines, and two colours flashing.
		if (shown % HEADLINE_TIME > HEADLINE_TIME - 0.12) return;
		const text = item(HEADLINES, Math.floor(shown / HEADLINE_TIME));
		const material: Material =
			Math.floor(shown / 0.15) % 2 === 0 ? "red" : "blue";
		for (const points of crisp(text, [0, HEADLINE_Y], m.facing))
			draw.poly(material, points, [0, HEADLINE_Y]);
	};

	const drawClose = (draw: Draw) => {
		const [x, y] = item(SPOTS, spot);
		draw.poly("red", box(x - 3.5, y - 3.5, x + 3.5, y + 3.5), [x, y]);
		for (const points of lettering("×", [x, y], 1, m.facing))
			draw.poly("paper", points, [x, y]);
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			if (t < CROUCH) return { input: NO_INPUT };
			if (passed(before, t, CROUCH)) {
				host.stretch(-0.3);
				host.cue(BOING);
				host.particles.push(...dust(host.random, m.x, m.y, 6));
			}
			if (t < UP) {
				const k = ease((t - CROUCH) / (UP - CROUCH));
				m.x = lerp(from[0], goal[0], k);
				m.y = lerp(from[1], goal[1], k) - Math.sin(k * Math.PI) * arc;
				m.vx = 0;
				m.vy = 0;
				m.grounded = false;
				return "carried";
			}
			if (passed(before, t, UP)) {
				[m.x, m.y] = goal;
				host.disguise(POPUP);
				host.cue(POP);
				host.flash = Math.max(host.flash, 0.3);
				host.say(SAID.ad);
				host.feel("happy", CLOSE - UP);
			}
			if (t < CLOSE) {
				shy -= dt;
				hopIn -= dt;
				if (hopIn <= 0 || (shy <= 0 && near(spot))) hop();
				return "carried";
			}
			if (passed(before, t, CLOSE)) {
				host.disguise(undefined);
				host.cue(SHUT);
				host.say(SAID.closed);
				letGo(host);
			}
			if ((m.grounded && t > CLOSE + 0.2) || t > CLOSE + FALL) return undefined;
			return { input: NO_INPUT };
		},
		draw(draw) {
			if (t < UP || t >= CLOSE) return;
			drawHeadline(draw);
			for (const points of crisp("CLAIM!", BUTTON_TEXT, m.facing))
				draw.poly(
					Math.floor(t / 0.3) % 2 === 0 ? "paper" : "yellow",
					points,
					BUTTON_TEXT,
				);
			drawClose(draw);
		},
		stop() {
			if (t >= CROUCH && t < CLOSE) letGo(host);
		},
	};
};
