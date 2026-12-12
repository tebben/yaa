// A sign guy: Yap gets down to the floor, plants a cardboard sign on a stick
// beside itself, such as WORKS ON MY MACHINE, nods at it, rattles a cup of
// coins at you, then pulls the sign up, tucks it under its arm and leaves.
import { HALF_WIDTH, type Input, NO_INPUT } from "../controller.ts";
import { clamp, oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { box } from "../shapes.ts";
import { type Antic, type AnticHost, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { fixed, hold } from "./items.ts";
import { lettering, textSize } from "./lettering.ts";
import { TOSS } from "./noises.ts";

const SAID = {
	pitch: [
		"Read it. Live it.",
		"Peer reviewed.",
		"Words to live by.",
		"This is my whole personality now.",
		"Don't @ me.",
		"Took me all sprint to make this.",
		"Nailed it. Literally.",
		"Honk if you agree.",
		"Put that in your README.",
	],
	beg: [
		"Spare some tokens?",
		"Tips accepted.",
		"Will review for food.",
		"Every coin goes to my GPU fund.",
		"Help a blob out.",
		"Anything helps. Not your code, though.",
		"Spare change? Spare commits?",
		"Pay me in exposure. Kidding. Pay me.",
	],
	leave: [
		"Tough crowd.",
		"Cheapskates.",
		"Same time tomorrow.",
		"Your loss.",
		"I'll be back. With a bigger sign.",
		"Off to the next PR.",
	],
};

const SIGNS = [
	"WILL CODE\nFOR BEER",
	"WORKS ON\nMY MACHINE",
	"SHIP IT",
	"NO TESTS\nNO PROBLEM",
	"HIRE ME",
	"REJECT\nALL PRS",
	"LGTM",
] as const;

// How long Yap tries to get down to the floor, and to walk to where the sign
// fits beside it.
const DOWN = 3;
const WALK = 2;
// The board: its padding, the gap between its rows, how high the stick holds
// it, how far it is from Yap, and how far from the window's sides.
const PAD = 3;
const GAP = 2;
const POST = 12;
const BESIDE = 10;
const MARGIN = 2;
// How near the window's side Yap walking off stops.
const OFF = 12;
// From Yap getting there: the sign held up and slammed in, the nodding at
// it, the cup rattled at you, the sign pulled up and the walk off.
const PLANT = 0.3;
const LIFTED = 12;
const PITCH = 0.6;
const NODS = [0.8, 3.4] as const;
const NOD = 0.45;
const SHOUT = 1.8;
const BEG = 3.6;
const RATTLES = [3.8, 6] as const;
const RATTLE = 0.22;
const PULL = 6.4;
const PULLED = 6.7;
const LEAVE = 6.8;
const END = 8.2;

const THUD: Cue = [
	tone("sine", 110, 0, 0.22, 0.22, 45),
	hiss(0, 0.15, 0.1, "lowpass", 700, 200),
];

const COINS: Cue = [
	tone("triangle", 2600, 0, 0.05, 0.06),
	tone("triangle", 3100, 0.04, 0.05, 0.05),
	tone("triangle", 2200, 0.08, 0.06, 0.04),
];

// A tin cup with coins showing over its rim.
const CUP = fixed([
	{ material: "bronze", points: box(-1.2, -2.8, 0, -2) },
	{ material: "cash", points: box(0, -2.6, 1.1, -2) },
	{ material: "metal", points: box(-1.6, -2, 1.6, 2) },
]);

// The sign under Yap's arm, edge on: the board and its stick.
const TUCKED = fixed([
	{ material: "wood", points: box(-9, -0.4, 5, 0.4) },
	{ material: "bread", points: box(-4, -1, 5, 1) },
]);

// The board's rows and size, in whole even pixels so it sits on pixels.
const measure = (text: string) => {
	const rows = text.split("\n");
	const width = Math.max(...rows.map((row) => textSize(row).width));
	const height = rows.length * textSize("A").height + GAP * (rows.length - 1);
	return {
		rows,
		width: 2 * Math.ceil((width + 2 * PAD) / 2),
		height: 2 * Math.ceil((height + 2 * PAD) / 2),
	};
};

// The sign standing on the ground at `gy`, its board's middle at `cx`, `lift`
// pixels up out of it: a stick, a framed piece of cardboard and the text.
const signAt = (text: string, cx: number, gy: number, lift: number) => {
	const { rows, width, height } = measure(text);
	const bottom = gy - POST - lift;
	const top = bottom - height;
	const polygons: Polygon[] = [
		{ material: "wood", points: box(cx - 1, bottom, cx + 1, gy - lift) },
		{
			material: "wood",
			points: box(cx - width / 2 - 1, top - 1, cx + width / 2 + 1, bottom + 1),
		},
		{
			material: "bread",
			points: box(cx - width / 2, top, cx + width / 2, bottom),
		},
	];
	const rowHeight = textSize("A").height;
	let rowTop = top + PAD;
	for (const row of rows) {
		// Centred so each glyph's pixels land on whole pixels.
		const at: Point = [
			cx + (textSize(row).width % 2) / 2,
			rowTop + rowHeight / 2,
		];
		for (const points of lettering(row, at))
			polygons.push({ material: "void", points });
		rowTop += rowHeight + GAP;
	}
	return polygons;
};

export const sign = (host: AnticHost): Antic => {
	const m = host.mover;
	const w = host.world.width;
	const text = oneOf(host.random, SIGNS);
	const { width } = measure(text);
	let phase: "down" | "walk" | "show" = "down";
	let time = 0;
	// Which side of Yap the sign goes, towards the middle, and where.
	let side: 1 | -1 = 1;
	let goal = m.x;
	let cx = 0;
	let gy = 0;
	let t = 0;

	// Down through the panels Yap stands on to the floor, a panel at a time.
	const getDown = (): Input | undefined => {
		if (m.y < host.world.floor && time < DOWN)
			return m.grounded ? { ...NO_INPUT, dropPressed: true } : NO_INPUT;
		if (!m.grounded) return NO_INPUT;
		side = m.x < w / 2 ? 1 : -1;
		// Where the board fits between Yap and the window's side.
		const reach = BESIDE + width + 1 + MARGIN;
		goal = clamp(
			side === 1 ? Math.min(m.x, w - reach) : Math.max(m.x, reach),
			HALF_WIDTH,
			w - HALF_WIDTH,
		);
		time = 0;
		return undefined;
	};

	const plant = () => {
		phase = "show";
		m.facing = side;
		gy = Math.round(m.y);
		const half = width / 2 + 1 + MARGIN;
		cx = Math.round(
			clamp(m.x + side * (BESIDE + width / 2), half, Math.max(half, w - half)),
		);
		host.stretch(0.12);
	};

	const lift = () => {
		if (t < PLANT) return LIFTED * (1 - t / PLANT);
		if (t < PULL) return 0;
		return LIFTED * ((t - PULL) / (PULLED - PULL));
	};

	const cup = (): Point => {
		const [x, y] = host.shape.hand;
		const rattle = Math.floor(t / (RATTLE / 2)) % 2 === 0 ? 0 : -1.5;
		return [x + 1, y - 1 + rattle];
	};
	const begging = () => t > BEG && t < PULL;
	const tucked = () => t >= PULLED;

	return {
		update(dt) {
			time += dt;
			if (phase === "down") {
				const going = getDown();
				if (going !== undefined) return { input: going };
				phase = "walk";
			}
			if (phase === "walk") {
				if (Math.abs(goal - m.x) >= 1 && time < WALK)
					return { input: { ...NO_INPUT, x: goal > m.x ? 1 : -1 } };
				plant();
			}
			const before = t;
			t += dt;
			const crossed = (s: number) => passed(before, t, s);
			if (crossed(PLANT)) {
				host.cue(THUD);
				host.shake = Math.max(host.shake, 2.5);
				host.particles.push(
					...dust(host.random, cx - 4, gy, 4),
					...dust(host.random, cx + 4, gy, 4),
				);
			}
			if (crossed(PITCH)) {
				host.say(SAID.pitch);
				host.feel("happy", BEG - PITCH);
			}
			// Nodding at the sign, leaning to it.
			if (t > NODS[0] && t < NODS[1]) {
				const k = Math.floor((t - NODS[0]) / NOD);
				if (k !== Math.floor((before - NODS[0]) / NOD)) host.stretch(-0.06);
				host.lean = k % 2 === 0 ? 0.12 * side : 0;
			} else host.lean = 0;
			if (crossed(SHOUT)) {
				const [x, y] = host.place([0, -36]);
				host.mess.shout("READ IT!", x, Math.max(2, y));
			}
			if (crossed(BEG)) {
				if (host.pointer !== undefined)
					m.facing = host.pointer[0] < m.x ? -1 : 1;
				host.say(SAID.beg);
			}
			if (
				t > RATTLES[0] &&
				t < RATTLES[1] &&
				Math.floor(t / RATTLE) !== Math.floor(before / RATTLE)
			) {
				host.cue(COINS);
				host.stretch(0.03);
			}
			if (crossed(PULL)) {
				m.facing = side;
				host.cue(TOSS);
			}
			if (crossed(LEAVE)) host.say(SAID.leave);
			if (t < LEAVE) return { input: NO_INPUT };
			// Off past where the sign stood, but not into the window's side.
			const clear = side === 1 ? m.x < w - OFF : m.x > OFF;
			return t < END && clear ? { input: { ...NO_INPUT, x: side } } : undefined;
		},
		draw(draw) {
			if (begging()) hold(draw, CUP, cup(), 0);
			if (tucked()) {
				const [x, y] = host.shape.hand;
				hold(draw, TUCKED, [x - 2, y], 0);
			}
		},
		scenery() {
			if (phase !== "show" || tucked()) return [];
			return signAt(text, cx, gy, lift());
		},
		stop() {
			if (begging()) host.mess.toss(CUP, host.place(cup()), 0, -40, 6);
			if (tucked())
				host.mess.toss(
					TUCKED,
					host.place(host.shape.hand),
					m.facing * 30,
					-60,
					4,
				);
		},
	};
};
