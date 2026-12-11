// What Yap does on its own: stands about, walks somewhere, jumps onto a
// panel, drops off one, or gets the zoomies. It presses the same input the
// player does, so it moves by the same rules.
import {
	HALF_WIDTH,
	type Input,
	type Mover,
	NO_INPUT,
	TUNE,
} from "./controller.ts";
import { between, clamp, oneOf, type Random } from "./math.ts";
import type { World } from "./world.ts";

export type Plan =
	| { kind: "idle"; left: number }
	| { kind: "walk"; left: number; goal: number }
	| { kind: "jump"; left: number; goal: number; hold: number; until?: number }
	| { kind: "drop"; left: number; started: boolean }
	| { kind: "zoom"; left: number; direction: 1 | -1 };

export const ZOOMIES = 2.8;

// How busy Yap is on its own: the share of plans that rest, and for how
// long, that walk, and that are zoomies. The rest of the plans jump onto a
// panel or drop off one. Besides plans: how often, each second, Yap starts an
// idle animation while it rests and does its special move while it moves,
// and after how many seconds of rest it naps.
export type Activity = {
	rest: number;
	restFor: readonly [number, number];
	walk: number;
	zoom: number;
	fidget: number;
	special: number;
	sleepAfter: number;
};

export const ACTIVITIES = {
	couch: {
		rest: 0.72,
		restFor: [4, 9],
		walk: 0.2,
		zoom: 0.03,
		fidget: 0.08,
		special: 0,
		sleepAfter: 10,
	},
	chill: {
		rest: 0.5,
		restFor: [2.5, 6],
		walk: 0.3,
		zoom: 0.04,
		fidget: 0.15,
		special: 0.01,
		sleepAfter: 25,
	},
	curious: {
		rest: 0.35,
		restFor: [1.5, 4],
		walk: 0.3,
		zoom: 0.1,
		fidget: 0.25,
		special: 0.03,
		sleepAfter: 60,
	},
	hyper: {
		rest: 0.25,
		restFor: [1, 2.4],
		walk: 0.25,
		zoom: 0.25,
		fidget: 0.3,
		special: 0.06,
		sleepAfter: Number.POSITIVE_INFINITY,
	},
	gremlin: {
		rest: 0.1,
		restFor: [0.4, 1.2],
		walk: 0.2,
		zoom: 0.4,
		fidget: 0.5,
		special: 0.25,
		sleepAfter: Number.POSITIVE_INFINITY,
	},
} as const satisfies Record<string, Activity>;

export const resting = (seconds: number): Plan => ({
	kind: "idle",
	left: seconds,
});

// The highest Yap can reach with a held jump, in art pixels.
const REACH =
	TUNE.jumpSpeed * TUNE.varJump + TUNE.jumpSpeed ** 2 / (2 * TUNE.gravity);

const walkSomewhere = (random: Random, world: World): Plan => ({
	kind: "walk",
	goal: between(random, 10, world.width - 10),
	left: 3,
});

const next = (
	m: Mover,
	world: World,
	random: Random,
	activity: Activity,
): Plan => {
	const roll = random();
	if (roll < activity.rest)
		return resting(between(random, ...activity.restFor));
	if (roll < activity.rest + activity.walk) return walkSomewhere(random, world);
	if (roll < 1 - activity.zoom) {
		const reachable = world.platforms.filter(
			(platform) =>
				platform.y < m.y - 3 &&
				m.y - platform.y < REACH - 2 &&
				platform.x2 - platform.x1 > 2 * HALF_WIDTH + 12 &&
				Math.abs(clamp(m.x, platform.x1, platform.x2) - m.x) < 60,
		);
		if (reachable.length > 0) {
			const platform = oneOf(random, reachable);
			const height = m.y - platform.y + 3;
			const free = TUNE.jumpSpeed ** 2 / (2 * TUNE.gravity);
			return {
				kind: "jump",
				goal: clamp(
					m.x + between(random, -30, 30),
					platform.x1 + 6,
					platform.x2 - 6,
				),
				hold: clamp((height - free) / TUNE.jumpSpeed + 0.03, 0, TUNE.varJump),
				left: 1.6,
			};
		}
		if (m.y < world.floor) return { kind: "drop", left: 1.4, started: false };
		return walkSomewhere(random, world);
	}
	return { kind: "zoom", left: between(random, 1.4, 2.2), direction: m.facing };
};

// The plan after this step, its input, and how fast Yap runs.
export const think = (
	plan: Plan,
	m: Mover,
	world: World,
	random: Random,
	activity: Activity,
	now: number,
	dt: number,
): { plan: Plan; input: Input; pace: number } => {
	let current = { ...plan, left: plan.left - dt };
	if (current.left <= 0 && m.grounded)
		current = next(m, world, random, activity);
	const input: { -readonly [K in keyof Input]: Input[K] } = { ...NO_INPUT };
	let pace = 1;
	switch (current.kind) {
		case "idle":
			break;
		case "walk": {
			const dx = current.goal - m.x;
			input.x = Math.abs(dx) > 2 ? (dx > 0 ? 1 : -1) : 0;
			if (input.x === 0) current.left = Math.min(current.left, 0.3);
			break;
		}
		case "jump": {
			const dx = current.goal - m.x;
			input.x = Math.abs(dx) > 2 ? (dx > 0 ? 1 : -1) : 0;
			if (current.until === undefined) {
				input.jumpPressed = true;
				current.until = now + current.hold;
			}
			input.jumpHeld = now < current.until;
			break;
		}
		case "drop":
			if (!current.started) {
				input.dropPressed = true;
				current.started = true;
			}
			break;
		case "zoom":
			pace = ZOOMIES;
			if (m.x < 14) current.direction = 1;
			if (m.x > world.width - 14) current.direction = -1;
			input.x = current.direction;
			break;
	}
	return { plan: current, input, pace };
};
