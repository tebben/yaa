// A crypto kiosk: Yap walks clear of the window's side and turns into a
// little booth under a striped awning whose screen shows YAP's chart going
// to the moon, coins popping, while it shouts TO THE MOON! and WAGMI!. Then
// it pulls the rug: the chart crashes, FUNDS ARE SAFU, and the booth dashes
// off the side of the window with a bag of money, to stroll back in from the
// other side as Yap, whistling, as if nothing happened.
import { HALF_WIDTH, NO_INPUT } from "../controller.ts";
import type { Draw, Form, Material } from "../forms.ts";
import { between, clamp, item, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { box, ellipse, outline } from "../shapes.ts";
import {
	type Antic,
	type AnticHost,
	makeRoom,
	passed,
	type Step,
} from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { lettering } from "./lettering.ts";
import { letGo } from "./toys.ts";

const SAID = {
	pump: [
		"Get in early. Trust me.",
		"Not financial advice. Buy now.",
		"Have fun staying poor.",
		"Number go up.",
		"Sell your GPU, buy YAP.",
		"Tokenomics: I get the tokens.",
		"It's not a pyramid, it's a triangle.",
		"Your agent should be mining this.",
	],
	rug: [
		"Funds are safu.",
		"Scheduled maintenance!",
		"Withdrawals paused. Briefly.",
		"It's a dip. Buy the dip.",
		"Smart contract did that, not me.",
	],
	back: [
		"What rug?",
		"Never heard of it.",
		"Crypto? Me? No.",
		"Lovely weather, isn't it?",
		"New coin next week. Totally different.",
		"I was here the whole time.",
	],
};

// The booth in form space: a counter that is Yap, a screen over it and an
// awning on top, striped in eight.
const STRIPES = 8;
const AWNING = 16;
// The screen, inside its frame, and the chart's columns and rows on it.
const SCREEN = box(-11, -36, 11, -16);
const COLUMNS = 20;
const CHART_LEFT = -10;
const CHART_BOTTOM = -17;
const CHART_ROWS = 9;

const KIOSK: Form = {
	label: "Crypto kiosk",
	outline: outline(
		[
			[0, 0],
			[12.5, 0],
			[13, -0.5],
			[13, -14],
			[12, -14],
			[12, -38],
			[AWNING, -38],
			[13, -43],
			[-13, -43],
			[-AWNING, -38],
			[-12, -38],
			[-12, -14],
			[-13, -14],
			[-13, -0.5],
			[-12.5, 0],
		],
		1,
	),
	face: {
		hollow: [0, -8, 0, 0],
		rim: false,
		eyes: [
			[-2, -8],
			[2, -8],
		],
	},
	feet: [],
	hand: [14, -10],
	mouth: [0, -5],
	extra(draw) {
		draw.poly("plastic", box(-12, -37, 12, -15), [0, -26]);
		draw.poly("void", SCREEN, [0, -26]);
		draw.poly("wood", box(-14, -15, 14, -13), [0, -14]);
		// The vendor's hatch, Yap's eyes looking out of it.
		draw.poly("void", box(-6, -11, 6, -5), [0, -8]);
		for (const x of [-9.5, 9.5]) {
			draw.poly("bronzeHi", ellipse([x, -8], 1.8, 1.8), [x, -8]);
			draw.poly("bronze", ellipse([x, -8], 0.8, 0.8), [x, -8]);
		}
		const width = (2 * AWNING) / STRIPES;
		for (let k = 0; k < STRIPES; k++) {
			const material: Material = k % 2 === 0 ? "red" : "yellow";
			const x0 = -AWNING + k * width;
			const x1 = x0 + width;
			draw.poly(
				material,
				[
					[x0 * 0.8, -43],
					[x1 * 0.8, -43],
					[x1, -38],
					[x0, -38],
				],
				[0, -40],
			);
			draw.poly(
				material,
				ellipse([x0 + width / 2, -38], width / 2, 1.2),
				[0, -40],
			);
		}
	},
};

const HALF = AWNING + 1;
const PUMP = 0.4;
const RUG = 5;
const DASH = 5.9;
// How long it stays gone, slides back in, strolls and stands.
const GONE = 0.9;
const SLIDE = 0.5;
const STROLL = 0.9;
const STAND = 0.5;
// A new point on the chart, this often.
const TICK = 0.1;
// A shout at a time, each gone before the next.
const SHOUTS: readonly (readonly [number, string])[] = [
	[0.6, "TO THE MOON!"],
	[2.1, "WAGMI!"],
	[3.6, "HODL!!!"],
	[RUG + 0.1, "FUNDS ARE SAFU"],
];
const GRAVITY = 420;

const KACHING: Cue = [
	tone("triangle", 2093, 0, 0.08, 0.06),
	tone("triangle", 2637, 0.06, 0.4, 0.06),
	hiss(0, 0.12, 0.05, "highpass", 5000),
];
const COIN: Cue = [
	tone("pulse25", 988, 0, 0.06, 0.04),
	tone("pulse25", 1319, 0.06, 0.22, 0.04),
];
// The chart falling off a cliff, and the floor giving way.
const CRASH: Cue = [
	tone("pulse", 880, 0, 1.1, 0.07, 55),
	tone("sine", 140, 0.2, 0.5, 0.2, 40),
	hiss(0.2, 0.6, 0.08, "lowpass", 1200, 150),
];
const WHOOSH: Cue = [
	hiss(0, 0.5, 0.09, "bandpass", 500, 3200),
	tone("pulse25", 300, 0, 0.4, 0.05, 1200),
];
// Whistling innocently: up, down, and a little tune.
const WHISTLE: Cue = [
	tone("sine", 1400, 0, 0.25, 0.06, 1900, 0.02),
	tone("sine", 1900, 0.3, 0.4, 0.06, 1250, 0.02),
	tone("sine", 1500, 0.8, 0.2, 0.05, undefined, 0.03),
	tone("sine", 1700, 1.05, 0.35, 0.05, undefined, 0.03),
];

// A coin or a note flying off the booth, in the world.
type Loot = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	age: number;
	material: Material;
};

type Phase =
	| { kind: "booth" }
	| { kind: "dash"; t: number; speed: number }
	| { kind: "gone"; t: number }
	| { kind: "slide"; t: number; from: number; to: number }
	| { kind: "stroll"; t: number };

export const crypto = (host: AnticHost): Antic => {
	const m = host.mover;
	let walked = 0;
	let t = 0;
	let phase: Phase = { kind: "booth" };
	// The chart, oldest first, each 0 to 1 of the screen's height.
	const chart: number[] = Array.from({ length: COLUMNS }, () => 0.1);
	let ticked = 0;
	let loot: Loot[] = [];
	let bag = false;

	const crashed = () => t >= RUG;

	const tick = () => {
		const last = item(chart, -1);
		const next = crashed()
			? last * 0.15
			: clamp(last + between(host.random, -0.04, 0.12), 0, 1);
		chart.shift();
		chart.push(next);
	};

	const pop = (material: Material, [x, y]: Point, up: number) =>
		loot.push({
			x,
			y,
			vx: between(host.random, -40, 40),
			vy: -between(host.random, up * 0.6, up),
			age: 0,
			material,
		});

	const shout = (text: string) => {
		const [x, y] = host.place([0, -43]);
		host.mess.shout(text, x, y - 40);
	};

	// The chart in green going up, or red once it crashed: a pixel a
	// column, joined down or up to the one before.
	const drawChart = (draw: Draw) => {
		const material: Material = crashed() ? "red" : "cash";
		const at: Point = [0, -26];
		for (const points of lettering("YAP", [0.5, -31.5], 1, m.facing))
			draw.poly(material, points, at);
		let before: number | undefined;
		for (const [k, value] of chart.entries()) {
			const row = CHART_BOTTOM - 1 - Math.round(value * (CHART_ROWS - 1));
			const top = Math.min(row, before ?? row);
			const bottom = Math.max(row, before ?? row);
			const x = CHART_LEFT + k;
			draw.poly(material, box(x, top, x + 1, bottom + 1), at);
			before = row;
		}
	};

	// The loot, held at the booth's back: a bag with a dollar on it.
	const drawBag = (draw: Draw) => {
		const at: Point = [-19, -6];
		draw.poly("cash", ellipse(at, 4.5, 4.2), at);
		draw.poly("cash", box(-20.5, -12.5, -17.5, -10), at);
		draw.poly("wood", box(-21, -11, -17, -10), at);
		for (const points of lettering("S", [-18.5, -5.5], 1, m.facing))
			draw.poly("leaf", points, at);
		draw.poly("leaf", box(-19, -10, -18, -2), at);
	};

	const leave = (): Step => {
		phase = { kind: "dash", t: 0, speed: 120 };
		m.facing = m.x < host.world.width / 2 ? -1 : 1;
		bag = true;
		host.cue(WHOOSH);
		return "carried";
	};

	const steps = {
		booth: (dt: number): Step => {
			const before = t;
			t += dt;
			if (t > PUMP) {
				ticked += dt;
				while (ticked >= TICK) {
					ticked -= TICK;
					tick();
				}
			}
			for (const [at, text] of SHOUTS) if (passed(before, t, at)) shout(text);
			if (t > PUMP && !crashed() && host.random() < dt * 7) {
				pop("bronzeHi", host.place([between(host.random, -9, 9), -38]), 130);
				if (host.random() < 0.4) host.cue(COIN);
			}
			if (passed(before, t, RUG)) {
				host.cue(CRASH);
				host.shake = Math.max(host.shake, 3);
				host.say(SAID.rug);
				host.feel("angry", DASH - RUG + 1);
			}
			if (t >= DASH) return leave();
			return { input: NO_INPUT };
		},
		dash: (dt: number): Step => {
			if (phase.kind !== "dash") return "carried";
			phase.speed += 500 * dt;
			m.x += m.facing * phase.speed * dt;
			host.lean = 0.2 * m.facing;
			if (host.random() < dt * 30)
				host.particles.push(...dust(host.random, m.x, m.y, 1));
			if (host.random() < dt * 8) pop("cash", host.place([-19, -10]), 60);
			const gone = m.x < -HALF - 4 || m.x > host.world.width + HALF + 4;
			if (!gone) return "carried";
			phase = { kind: "gone", t: 0 };
			host.lean = 0;
			bag = false;
			host.disguise(undefined);
			return "carried";
		},
		gone: (): Step => {
			if (phase.kind !== "gone" || phase.t < GONE) return "carried";
			// Back in from the other side, on the floor.
			const { width } = host.world;
			const from = m.facing > 0 ? -HALF_WIDTH * 2 : width + HALF_WIDTH * 2;
			const to = m.facing > 0 ? HALF_WIDTH * 3 : width - HALF_WIDTH * 3;
			m.x = from;
			m.y = host.world.floor;
			phase = { kind: "slide", t: 0, from, to };
			host.cue(WHISTLE);
			host.say(SAID.back);
			host.feel("happy", SLIDE + STROLL + STAND);
			return "carried";
		},
		slide: (): Step => {
			if (phase.kind !== "slide") return "carried";
			const k = clamp(phase.t / SLIDE, 0, 1);
			m.x = phase.from + (phase.to - phase.from) * k;
			if (k < 1) return "carried";
			letGo(host);
			phase = { kind: "stroll", t: 0 };
			return { input: NO_INPUT };
		},
		stroll: (): Step | undefined => {
			if (phase.kind !== "stroll") return undefined;
			if (phase.t < STROLL)
				return { input: { ...NO_INPUT, x: m.facing }, pace: 0.5 };
			return phase.t < STROLL + STAND ? { input: NO_INPUT } : undefined;
		},
	};

	return {
		update(dt) {
			for (const coin of loot) {
				coin.age += dt;
				coin.vy += GRAVITY * dt;
				coin.x += coin.vx * dt;
				coin.y += coin.vy * dt;
			}
			loot = loot.filter((coin) => coin.age < 1.2);
			if (t === 0) {
				walked += dt;
				const walk = makeRoom(host, HALF, walked);
				if (walk !== undefined) return walk;
				host.disguise(KIOSK);
				host.cue(KACHING);
				host.say(SAID.pump);
				host.feel("happy", RUG);
			}
			if (phase.kind !== "booth") phase.t += dt;
			return steps[phase.kind](dt);
		},
		draw(draw) {
			if (t > 0 && phase.kind === "booth") drawChart(draw);
			if (bag) drawBag(draw);
		},
		scenery(): Polygon[] {
			return loot.map((coin) => {
				const x = Math.round(coin.x);
				const y = Math.round(coin.y);
				return {
					material: coin.material,
					points:
						coin.material === "cash"
							? box(x - 1, y, x + 2, y + 1)
							: box(x, y, x + 2, y + 2),
				};
			});
		},
		stop() {
			if (phase.kind !== "booth" && phase.kind !== "stroll") letGo(host);
		},
	};
};
