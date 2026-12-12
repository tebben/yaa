// A fly swat: a fly buzzes around Yap in erratic loops; Yap gets a swatter,
// chases it and swings, missing every time and getting angrier. Then the fly
// lands on an icon or a label and Yap leaps at it with a wild swing that
// smacks the thing crooked as the fly escapes; with nothing on the page it
// lands on the floor and Yap smacks that. "It was a feature." The thing
// glides back to its place after.
import { HALF_WIDTH, type Mover, NO_INPUT } from "../controller.ts";
import {
	between,
	clamp,
	ease,
	lerp,
	oneOf,
	type Point,
	type Random,
} from "../math.ts";
import { dust } from "../particles.ts";
import type { Polygon } from "../raster.ts";
import { box } from "../shapes.ts";
import { surfaceBelow, type World } from "../world.ts";
import {
	type Antic,
	type AnticHost,
	type AnticStart,
	type Grip,
	passed,
	type Step,
} from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { drawParts, fixed, type Part } from "./items.ts";
import { TOSS } from "./noises.ts";
import { leapAt, leapTime, letGo } from "./toys.ts";

const SAID = {
	notice: [
		"Oh, a fly.",
		"Bug spotted. Literally.",
		"There's a bug in prod.",
		"I'll squash this bug myself.",
		"Nobody move.",
		"You. Fly. Outside. Now.",
	],
	miss: [
		"HOLD STILL!",
		"Come here!",
		"Stop dodging!",
		"I'll get you!",
		"It's faster than our CI.",
		"Missed? Impossible.",
		"This bug has better uptime than you.",
		"Stand still and die!",
	],
	feature: [
		"It was a feature.",
		"Not a bug. A feature.",
		"Working as intended.",
		"Won't fix.",
		"Closed: can't reproduce.",
		"That icon had it coming.",
		"Moving it to the backlog.",
		"Collateral damage. Ship it.",
	],
};

// The swatter about Yap's hand, pointing up: a long handle and a mesh head,
// whose middle is REACH from the hand.
const REACH = 13;
const SWATTER_PARTS: readonly Part[] = [
	{ material: "metal", points: box(-0.5, -10, 0.5, 0.5) },
	{ material: "blue", points: box(-3, -16, 3, -10) },
	{ material: "void", points: box(-1, -14, 0, -13) },
	{ material: "void", points: box(1, -14, 2, -13) },
	{ material: "void", points: box(-2, -12, -1, -11) },
	{ material: "void", points: box(0, -12, 1, -11) },
];
// Thrown away, it turns about its middle.
const SWATTER = fixed(
	SWATTER_PARTS.map(({ material, points }) => ({
		material,
		points: points.map(([x, y]): Point => [x, y + 8]),
	})),
);

// How the swatter is turned: at rest, raised back, swung down at the
// floor, and how far up a wild swing winds.
const REST = 0.35;
const RAISED = -1;
const SMASHED = 1.6;
const WILD = -1.5;
const FLOOR = 1.95;
const LEVEL = Math.PI / 2;

const INTRO = 0.7;
// A swing: wound up, swung through, and back.
const WIND_UP = 0.18;
const SWUNG = 0.26;
const SWING = 0.42;
const MISSES = 3;
// A chase swings once close enough after CHASE, or anyway after CHASE_MOST.
const CHASE = 0.5;
const CHASE_MOST = 1.3;
const CLOSE = 16;
// The fly landing, the wind-up of a wild swing on the floor, and the smack.
const LANDING = 0.7;
const WINDING = 0.45;
const SMACK = 0.12;
const SAY_AFTER = 0.4;
const PUT_BACK = 1.8;
const THROW_AWAY = 2.2;
const AFTER = 2.8;
// The thing smacked: how far it sags and tilts.
const SAG = 3;
const TILT = 0.32;

// A wobbling buzz, looped while the fly flies.
const BUZZ_NOTE = 0.12;
const BUZZ: Cue = Array.from({ length: 16 }, (_, k) =>
	tone(
		"pulse25",
		200 + 45 * Math.sin(k * 1.7),
		k * BUZZ_NOTE,
		BUZZ_NOTE + 0.02,
		0.028,
		200 + 45 * Math.sin((k + 1) * 1.7),
	),
);
const BUZZ_LENGTH = 16 * BUZZ_NOTE;

// The fly getting away, rising and mocking.
const BUZZ_OFF: Cue = [tone("pulse25", 220, 0, 0.7, 0.04, 700, 0.06)];

const WHOOSH: Cue = [hiss(0, 0.14, 0.09, "bandpass", 800, 3200)];

const SMACK_CUE: Cue = [
	hiss(0, 0.25, 0.24, "lowpass", 3000, 200),
	tone("sine", 150, 0, 0.22, 0.22, 55),
	tone("triangle", 1900, 0, 0.04, 0.06),
];

type Phase =
	| "intro"
	| "chase"
	| "swing"
	| "land"
	| "leap"
	| "windUp"
	| "smack"
	| "after";

// The fly: where it is, the spot it loops about, where it lands at the end
// and its speed as it escapes.
type Fly = {
	x: number;
	y: number;
	home: Point;
	perch: Point | undefined;
	escape: Point | undefined;
	gone: boolean;
};

// Where a wild swing at a thing starts and ends:Yap's feet such that the
// swatter's head, swung level, comes down on it.
type Target = {
	readonly grip: Grip;
	readonly from: Point;
	readonly to: Point;
	readonly time: number;
};

// One of the things nearest Yap that the fly can land on.
const pickTarget = (
	grips: readonly Grip[],
	m: Mover,
	world: World,
	random: Random,
): Grip | undefined => {
	const fine = grips.filter(
		(grip) =>
			grip.x2 - grip.x1 < 80 &&
			grip.x1 >= 0 &&
			grip.x2 <= world.width &&
			grip.y1 >= 0 &&
			grip.y2 < world.floor - 2,
	);
	const distance = (grip: Grip) =>
		Math.abs((grip.x1 + grip.x2) / 2 - m.x) + Math.abs(grip.y2 - m.y);
	const nearest = [...fine]
		.sort((a, b) => distance(a) - distance(b))
		.slice(0, 4);
	return nearest.length === 0 ? undefined : oneOf(random, nearest);
};

export const swat: AnticStart = (host, grips) =>
	swatting(host, pickTarget(grips, host.mover, host.world, host.random));

const swatting = (host: AnticHost, grip: Grip | undefined): Antic => {
	const m = host.mover;
	const { width } = host.world;
	let t = 0;
	let phase: Phase = "intro";
	let p = 0;
	let misses = 0;
	let held = true;
	let moved = false;
	let target: Target | undefined;
	let smackedAt = 0;
	const tilt = host.random() < 0.5 ? -TILT : TILT;
	const hand = () => host.shape.hand;

	// A spot about Yap's head for the fly to loop around.
	const nearYap = (): Point => {
		const side = host.random() < 0.5 ? -1 : 1;
		return [
			clamp(m.x + side * between(host.random, 14, 34), 10, width - 10),
			Math.max(10, m.y - between(host.random, 10, 22)),
		];
	};
	const fly: Fly = {
		x: m.x + m.facing * 20,
		y: m.y - 18,
		home: nearYap(),
		perch: undefined,
		escape: undefined,
		gone: false,
	};
	host.say(SAID.notice);
	host.feel("angry", 3);
	host.cue(BUZZ);

	const buzzing = () =>
		!fly.gone && fly.escape === undefined && fly.perch === undefined;

	const moveFly = (dt: number) => {
		if (fly.gone) return;
		if (fly.escape !== undefined) {
			fly.x += fly.escape[0] * dt;
			fly.y += fly.escape[1] * dt;
			fly.gone = fly.y < -6 || fly.x < -6 || fly.x > width + 6;
			return;
		}
		// Erratic loops about its spot, or straight to where it lands.
		const [tx, ty] = fly.perch ?? [
			fly.home[0] + 13 * Math.cos(t * 7) + 4 * Math.sin(t * 19),
			fly.home[1] + 6 * Math.sin(t * 11) + 2 * Math.cos(t * 23),
		];
		const k = Math.min(1, dt * (fly.perch === undefined ? 7 : 5));
		fly.x = clamp(fly.x + (tx - fly.x) * k, 3, width - 3);
		fly.y = clamp(fly.y + (ty - fly.y) * k, 3, host.world.floor - 2);
	};

	const getAway = () => {
		fly.perch = undefined;
		fly.escape = [(fly.x < m.x ? -1 : 1) * 140, -190];
		host.cue(BUZZ_OFF);
	};

	// The swatter's turn about the hand, by phase.
	const angle = (): number => {
		switch (phase) {
			case "intro":
			case "chase":
				return REST;
			case "swing":
				if (p < WIND_UP) return lerp(REST, RAISED, ease(p / WIND_UP));
				if (p < SWUNG)
					return lerp(RAISED, SMASHED, (p - WIND_UP) / (SWUNG - WIND_UP));
				return lerp(SMASHED, REST, ease((p - SWUNG) / (SWING - SWUNG)));
			case "land":
				return lerp(REST, RAISED, ease(clamp(p / LANDING, 0, 1)));
			case "leap":
				return lerp(RAISED, WILD, ease(clamp(p / (target?.time ?? 1), 0, 1)));
			case "windUp":
				return lerp(RAISED, WILD, ease(clamp(p / WINDING, 0, 1)));
			case "smack":
			case "after": {
				const hit = target === undefined ? FLOOR : LEVEL;
				const since = t - smackedAt;
				if (since < SMACK) return lerp(WILD, hit, since / SMACK);
				return lerp(hit, REST, ease(clamp((since - 0.5) / 0.4, 0, 1)));
			}
		}
	};

	// Where Yap's feet go to swing level at the thing, from the side it
	// stands on if there is room there.
	const aimAt = (at: Grip): Target => {
		const cx = (at.x1 + at.x2) / 2;
		const cy = (at.y1 + at.y2) / 2;
		const reach = hand()[0] + REACH;
		const inside = (x: number) => x >= HALF_WIDTH && x <= width - HALF_WIDTH;
		let facing: 1 | -1 = m.x <= cx ? 1 : -1;
		if (!inside(cx - facing * reach)) facing = facing === 1 ? -1 : 1;
		m.facing = facing;
		const to: Point = [
			clamp(cx - facing * reach, HALF_WIDTH, width - HALF_WIDTH),
			Math.min(cy - hand()[1], host.world.floor),
		];
		const from: Point = [m.x, m.y];
		return { grip: at, from, to, time: leapTime(from, to) };
	};

	const smack = () => {
		smackedAt = t;
		phase = "smack";
		p = 0;
		host.cue(SMACK_CUE);
		host.shake = Math.max(host.shake, 4);
		host.stretch(-0.2);
		host.feel("angry", 3);
		// Right where the fly sat a moment ago.
		host.mess.shout("SMACK!", fly.x, fly.y - 20);
		host.particles.push(...dust(host.random, fly.x, fly.y + 2, 8));
		getAway();
	};

	// The thing smacked, sagging and tilting with a wobble.
	const sag = () => {
		if (target === undefined) return;
		const since = t - smackedAt;
		const k = ease(clamp(since / 0.25, 0, 1));
		const wobble = 1 + 0.35 * Math.sin(since * 14) * Math.exp(-since * 3);
		target.grip.move(m.facing * k, SAG * k, tilt * k * wobble);
		moved = true;
	};

	const putBack = () => {
		if (moved && target !== undefined) target.grip.putBack();
		moved = false;
	};

	const throwAway = () => {
		if (!held) return;
		held = false;
		host.mess.toss(
			SWATTER,
			host.place(hand()),
			-m.facing * between(host.random, 70, 110),
			-between(host.random, 150, 190),
			-m.facing * 10,
		);
		host.cue(TOSS);
	};

	const steps: Record<Phase, (dt: number) => Step | undefined> = {
		intro: () => {
			if (p < INTRO) return { input: NO_INPUT };
			phase = "chase";
			p = 0;
			return { input: NO_INPUT };
		},
		chase: () => {
			const dx = fly.x - m.x;
			if ((p > CHASE && Math.abs(dx) < CLOSE) || p > CHASE_MOST) {
				m.facing = dx < 0 ? -1 : 1;
				phase = "swing";
				p = 0;
				return { input: NO_INPUT };
			}
			return {
				input: { ...NO_INPUT, x: Math.abs(dx) < 8 ? 0 : dx > 0 ? 1 : -1 },
				pace: 1.2,
			};
		},
		swing: (dt) => {
			host.lean = p > WIND_UP && p < SWING ? 0.15 * m.facing : 0;
			if (passed(p - dt, p, SWUNG)) {
				host.cue(WHOOSH);
				host.stretch(-0.12);
				misses += 1;
				fly.home = nearYap();
				if (misses === 1 || misses === MISSES) host.say(SAID.miss);
				host.feel("angry", 3);
			}
			if (p < SWING) return { input: NO_INPUT };
			host.lean = 0;
			p = 0;
			if (misses < MISSES) {
				phase = "chase";
				return { input: NO_INPUT };
			}
			phase = "land";
			if (grip === undefined) {
				const reach = hand()[0] + REACH * Math.sin(FLOOR);
				if (m.x + m.facing * reach < 3 || m.x + m.facing * reach > width - 3)
					m.facing = m.facing === 1 ? -1 : 1;
				const x = clamp(m.x + m.facing * reach, 3, width - 3);
				fly.perch = [x, surfaceBelow(host.world, x, m.y - 2) - 1];
			} else {
				target = aimAt(grip);
				fly.perch = [
					between(host.random, grip.x1 + 1, grip.x2 - 1),
					grip.y1 - 1,
				];
			}
			return { input: NO_INPUT };
		},
		land: () => {
			if (p < LANDING) return { input: NO_INPUT };
			p = 0;
			phase = target === undefined ? "windUp" : "leap";
			host.stretch(target === undefined ? 0.25 : -0.3);
			if (target === undefined) return { input: NO_INPUT };
			host.particles.push(...dust(host.random, m.x, m.y, 5));
			return "carried";
		},
		leap: () => {
			if (target === undefined) return { input: NO_INPUT };
			[m.x, m.y] = leapAt(target.from, target.to, p / target.time);
			m.grounded = false;
			if (p >= target.time) smack();
			return "carried";
		},
		windUp: () => {
			if (p >= WINDING) smack();
			return { input: NO_INPUT };
		},
		smack: () => {
			sag();
			if (p < SMACK)
				return target === undefined ? { input: NO_INPUT } : "carried";
			if (target !== undefined) letGo(host);
			phase = "after";
			p = 0;
			return { input: NO_INPUT };
		},
		after: (dt) => {
			if (passed(p - dt, p, SAY_AFTER)) {
				host.say(SAID.feature);
				host.feel("happy", 2);
			}
			if (p < PUT_BACK) sag();
			else putBack();
			if (p >= THROW_AWAY) throwAway();
			return p < AFTER ? { input: NO_INPUT } : undefined;
		},
	};

	let buzzed = 0;
	return {
		update(dt) {
			t += dt;
			p += dt;
			moveFly(dt);
			if (buzzing() && t - buzzed >= BUZZ_LENGTH) {
				buzzed = t;
				host.cue(BUZZ);
			}
			return steps[phase](dt);
		},
		draw(draw) {
			if (held) drawParts(draw, SWATTER_PARTS, hand(), angle());
		},
		scenery() {
			if (fly.gone) return [];
			return flyPolygons(fly.x, fly.y, fly.perch !== undefined, t);
		},
		stop() {
			host.lean = 0;
			putBack();
			throwAway();
		},
	};
};

// A fly: a dark body and wings that flicker as they beat, still once it
// sits.
const flyPolygons = (
	fx: number,
	fy: number,
	sitting: boolean,
	t: number,
): Polygon[] => {
	const x = Math.round(fx);
	const y = Math.round(fy);
	const up = sitting || Math.floor(t * 40) % 2 === 0;
	const wings = up
		? [box(x - 2, y - 3, x - 1, y - 1), box(x + 1, y - 3, x + 2, y - 1)]
		: [box(x - 3, y - 1, x - 1, y), box(x + 1, y - 1, x + 3, y)];
	return [
		...wings.map((points): Polygon => ({ material: "metal", points })),
		{ material: "void", points: box(x - 1, y - 1, x + 1, y + 1) },
	];
};
