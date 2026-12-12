// The bugs that come out while Yap is played, each its own way of moving and
// of being got: a beetle that crawls along its ledge; a flea that hops along
// it, towards Yap when near; a fly that hovers over it and comes for Yap when
// near; a memory leak that oozes along, growing, and takes more hits the
// bigger it gets; a null pointer that floats like the fly but is only there
// now and then; a flaky test that turns from green, harmless, to red, which
// bites even when landed on, and back; and a merge conflict that, hit,
// splits into its two halves, which run off either way. Units are art pixels
// and seconds; x is a bug's middle and y its bottom.
import { between, clamp, type Point, type Random } from "../math.ts";
import { surfaceBelow, type World } from "../world.ts";
import type { Ledge } from "./reach.ts";

export type BugKind =
	| "beetle"
	| "flea"
	| "fly"
	| "leak"
	| "null"
	| "flaky"
	| "conflict"
	| "half";

// The kinds that come out on their own; a half comes of a merge conflict.
export const BUG_KINDS: readonly BugKind[] = [
	"beetle",
	"flea",
	"fly",
	"leak",
	"null",
	"flaky",
	"conflict",
];

// What each kind scores, more for the harder to get, against a gem's one; a
// memory leak's is for each hit it took.
export const WORTH: Readonly<Record<BugKind, number>> = {
	beetle: 5,
	flea: 8,
	fly: 12,
	leak: 4,
	null: 12,
	flaky: 8,
	conflict: 4,
	half: 6,
};

// How long a bug takes to come out, harmless and unharmed meanwhile, and
// how long a dead one shows.
export const EMERGE = 0.6;
export const DEAD_TIME = 0.6;
// How long a memory leak takes to grow full size, how much a hit shrinks
// it, so a full grown one takes three, and how long a bug that took a hit
// it lived through cannot be hit again.
export const LEAK_GROW = 20;
const LEAK_SHRINK = 0.34;
const HURT_TIME = 0.35;
// A null pointer's round: there for NULL_SOLID seconds, then gone for the
// rest of NULL_CYCLE; and the last part of it there, when it flickers.
export const NULL_CYCLE = 2.8;
export const NULL_SOLID = 1.6;
export const NULL_FADING = 0.35;
// How long a flaky test stays green and red, and how long before it turns
// it warns.
const GREEN_TIME: readonly [number, number] = [1.6, 2.8];
const RED_TIME: readonly [number, number] = [1.2, 2];
export const TURNING = 0.35;

const GRAVITY = 600;
// How fast each kind that crawls goes.
const CRAWL: Readonly<Partial<Record<BugKind, number>>> = {
	beetle: 16,
	leak: 8,
	flaky: 20,
	conflict: 12,
	half: 34,
};
const HOP = [42, 150] as const;
// How fast the kinds that fly go.
const FLY: Readonly<Partial<Record<BugKind, number>>> = { fly: 22, null: 14 };
// How near Yap a flea hops towards it and a flier comes for it.
const NOTICE = 80;
// How high over its ledge a flier hovers.
const HOVER = 16;
const CALM = 2;

export type Bug = {
	kind: BugKind;
	x: number;
	y: number;
	vx: number;
	vy: number;
	facing: 1 | -1;
	grounded: boolean;
	age: number;
	// Seconds before a flea hops again, or a flaky test turns.
	wait: number;
	// Where a flier hovers when Yap is not near.
	home: Point;
	// Seconds left in which it leaves Yap alone, after a bite.
	calm: number;
	// How grown a memory leak is, 0 to 1.
	grown: number;
	// Hits it took, and seconds left before it can take another.
	hits: number;
	hurt: number;
	// A flaky test failing, which bites.
	red: boolean;
	// Which half of a merge conflict: ours, -1, or theirs, 1.
	side: 1 | -1;
	// How it died, and how long ago: squashed flat, struck and thrown, or
	// split in two.
	dead: { how: "squashed" | "struck" | "split"; t: number } | undefined;
};

const flies = (kind: BugKind) => FLY[kind] !== undefined;

// How far a bug reaches either side of its middle, and how tall it is: a
// memory leak more as it grows.
export const sizeOf = (bug: Bug): { half: number; tall: number } => {
	switch (bug.kind) {
		case "leak":
			return {
				half: 3 + Math.round(5 * bug.grown),
				tall: 4 + Math.round(6 * bug.grown),
			};
		case "null":
			return { half: 4, tall: 8 };
		case "flaky":
			return { half: 3, tall: 8 };
		case "conflict":
			return { half: 5, tall: 10 };
		case "half":
			return { half: 3, tall: 6 };
		default:
			return { half: 3, tall: 5 };
	}
};

// A bug of `kind` coming out on `ledge` at x.
export const hatch = (
	kind: BugKind,
	ledge: Ledge,
	x: number,
	random: Random,
): Bug => ({
	kind,
	x,
	y: flies(kind) ? ledge.y - HOVER : ledge.y,
	vx: 0,
	vy: 0,
	facing: random() < 0.5 ? -1 : 1,
	grounded: !flies(kind),
	age: 0,
	wait:
		kind === "flaky"
			? between(random, ...GREEN_TIME)
			: between(random, 0.6, 1.6),
	home: [x, ledge.y - HOVER],
	calm: 0,
	grown: 0,
	hits: 0,
	hurt: 0,
	red: false,
	side: 1,
	dead: undefined,
});

// Having bitten Yap at x, the bug turns away and leaves it alone a while.
export const backOff = (bug: Bug, x: number) => {
	bug.calm = CALM;
	bug.facing = bug.x < x ? -1 : 1;
};

// Whether a bug is about: out, alive, and for a null pointer, there.
export const alive = (bug: Bug) =>
	bug.dead === undefined &&
	bug.age >= EMERGE &&
	(bug.kind !== "null" || solid(bug));

// Whether a null pointer is there now, to hit and to bite.
export const solid = (bug: Bug) => (bug.age - EMERGE) % NULL_CYCLE < NULL_SOLID;

// Whether a bug can be hit now.
export const hittable = (bug: Bug) => alive(bug) && bug.hurt === 0;

// Whether a bug bites what touches it: a flaky test only while red.
export const bites = (bug: Bug) =>
	hittable(bug) && bug.calm === 0 && (bug.kind !== "flaky" || bug.red);

// Whether a bug cannot be landed on: a red flaky test, which bites instead.
export const spiky = (bug: Bug) => bug.kind === "flaky" && bug.red;

// The ledge a bug on the ground stands on: its ends.
const ledgeUnder = (world: World, bug: Bug): [number, number] | undefined => {
	if (bug.y === world.floor) return [0, world.width];
	const platform = world.platforms.find(
		(p) => p.y === bug.y && bug.x >= p.x1 && bug.x <= p.x2,
	);
	return platform && [platform.x1, platform.x2];
};

// Falls until it lands on what is under it.
const fall = (bug: Bug, world: World, dt: number) => {
	const top = Math.round(bug.y);
	const { half } = sizeOf(bug);
	bug.vy += GRAVITY * dt;
	bug.x = clamp(bug.x + bug.vx * dt, half, world.width - half);
	bug.y += bug.vy * dt;
	const surface = bug.vy > 0 ? surfaceBelow(world, bug.x, top) : world.floor;
	if (bug.y < surface) return;
	bug.y = surface;
	bug.vx = 0;
	bug.vy = 0;
	bug.grounded = true;
};

// Kills a bug: squashed, it lies flat; struck, it flies off tumbling, away
// from `from`.
const kill = (bug: Bug, how: "squashed" | "struck", from: number) => {
	bug.dead = { how, t: 0 };
	if (how === "squashed") return;
	bug.vx = (bug.x < from ? -1 : 1) * 70;
	bug.vy = -140;
};

// Hits a bug, from Yap at `from`. A grown memory leak lives through hits,
// shrinking with each, up to three; a merge conflict splits; the rest die.
export const hit = (
	bug: Bug,
	how: "squashed" | "struck",
	from: number,
): "dead" | "hurt" | "split" => {
	bug.hits += 1;
	if (bug.kind === "conflict") {
		bug.dead = { how: "split", t: 0 };
		return "split";
	}
	if (bug.kind === "leak" && bug.grown >= LEAK_SHRINK) {
		bug.hurt = HURT_TIME;
		bug.grown -= LEAK_SHRINK;
		bug.facing = bug.x < from ? -1 : 1;
		return "hurt";
	}
	kill(bug, how, from);
	return "dead";
};

// What a bug scores when it dies.
export const worthOf = (bug: Bug) => WORTH[bug.kind] * Math.max(1, bug.hits);

// A merge conflict's two halves, out at once, running off either way, a
// moment before they can be hit.
export const halves = (bug: Bug): Bug[] =>
	([-1, 1] as const).map((side) => ({
		...bug,
		kind: "half",
		x: bug.x + side * 3,
		facing: side,
		side,
		hits: 0,
		hurt: HURT_TIME,
		dead: undefined,
		home: [bug.home[0], bug.home[1]],
	}));

// Moves a bug on by `dt` with Yap's feet at `yap`, `pace` times as fast as
// at first; whether it is still about.
export const moveBug = (
	bug: Bug,
	world: World,
	yap: Point,
	random: Random,
	dt: number,
	pace = 1,
): boolean => {
	bug.age += dt;
	const dead = bug.dead;
	if (dead !== undefined) {
		dead.t += dt;
		if (dead.how === "struck") {
			bug.vy += GRAVITY * dt;
			bug.x += bug.vx * dt;
			bug.y += bug.vy * dt;
		}
		return dead.t < DEAD_TIME;
	}
	if (bug.age < EMERGE) return true;
	bug.calm = Math.max(0, bug.calm - dt);
	bug.hurt = Math.max(0, bug.hurt - dt);
	if (bug.kind === "leak") bug.grown = Math.min(1, bug.grown + dt / LEAK_GROW);
	if (bug.kind === "flaky") {
		bug.wait -= dt;
		if (bug.wait <= 0) {
			bug.red = !bug.red;
			bug.wait = between(random, ...(bug.red ? RED_TIME : GREEN_TIME));
		}
	}
	const [yx, yy] = yap;
	const near = bug.calm === 0 && Math.hypot(yx - bug.x, yy - bug.y) < NOTICE;
	const { half, tall } = sizeOf(bug);
	const speed = FLY[bug.kind];
	if (speed !== undefined) {
		const [gx, gy] = near
			? [yx, yy - 8]
			: [
					bug.home[0] + Math.sin(bug.age * 0.9) * 14,
					bug.home[1] + Math.sin(bug.age * 1.7) * 4,
				];
		const dx = gx - bug.x;
		const dy = gy - bug.y;
		const distance = Math.hypot(dx, dy);
		if (distance > 1) {
			bug.x += (dx / distance) * speed * pace * dt;
			bug.y += (dy / distance) * speed * pace * dt;
		}
		if (Math.abs(dx) > 1) bug.facing = dx > 0 ? 1 : -1;
		bug.x = clamp(bug.x, half, world.width - half);
		// It keeps under the top panels, which have no room for it.
		bug.y = clamp(bug.y, HOVER + tall, world.floor - 2);
		return true;
	}
	const ends = bug.grounded ? ledgeUnder(world, bug) : undefined;
	if (ends === undefined) {
		// In the air, or its panel moved away.
		bug.grounded = false;
		fall(bug, world, dt);
		return true;
	}
	const [x1, x2] = ends;
	const crawl = CRAWL[bug.kind];
	if (crawl !== undefined) {
		// A half runs where it was sent; the rest turn now and then.
		if (bug.kind !== "half" && random() < dt * 0.15)
			bug.facing = bug.facing > 0 ? -1 : 1;
		const x = bug.x + bug.facing * crawl * pace * dt;
		if (x - half < x1 || x + half > x2) bug.facing = bug.facing > 0 ? -1 : 1;
		else bug.x = x;
		return true;
	}
	bug.wait -= dt;
	if (bug.wait > 0) return true;
	if (near && Math.abs(yy - bug.y) < 2) bug.facing = yx > bug.x ? 1 : -1;
	// A hop goes about this far; it turns rather than hop off its ledge.
	const reach = (HOP[0] * 2 * HOP[1]) / GRAVITY;
	const landing = bug.x + bug.facing * reach;
	if (landing - half < x1 || landing + half > x2)
		bug.facing = bug.facing > 0 ? -1 : 1;
	bug.vx = bug.facing * HOP[0];
	bug.vy = -HOP[1];
	bug.grounded = false;
	bug.wait = between(random, 0.7, 1.8) / pace;
	fall(bug, world, dt);
	return true;
};
