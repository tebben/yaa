// What Yap gets up to in asshole mode (docs/spec/15-yap.md, Asshole mode):
// an antic runs for a few seconds on Yap's own time, drives Yap through a
// narrow view of it, draws what Yap holds, and cleans up after itself when it
// is cut short. Units are art pixels and seconds.
import { type Input, type Mover, NO_INPUT } from "../controller.ts";
import type { Mood } from "../eyes.ts";
import type { Draw, Form } from "../forms.ts";
import { clamp, type Point, type Random } from "../math.ts";
import type { Particle } from "../particles.ts";
import type { World } from "../world.ts";
import type { Mess } from "./mess.ts";

// The sounds Yap makes, which the page plays if Yap's sound is on, and a
// game plays as its own: an antic's, the whip's crack and the charge, and
// while played, a bug coming out, squashed, struck or biting, a gem, and a
// combo's multiplier going up.
export type Cue =
	| "crack"
	| "charge"
	| "gem"
	| "combo"
	| "pop"
	| "squish"
	| "whack"
	| "ouch"
	| "pssht"
	| "gulp"
	| "burp"
	| "crush"
	| "toss"
	| "yeet"
	| "clonk"
	| "clink"
	| "lighter"
	| "puff"
	| "flick"
	| "munch"
	| "spit"
	| "rip"
	| "boing"
	| "vroom"
	| "backfire"
	| "snicker"
	| "organ";

// Something on the page Yap can take hold of: an icon or a label, by its box
// at rest. `move` shows it `dx`, `dy` from there, turned by `angle`.
export type Grip = {
	readonly x1: number;
	readonly y1: number;
	readonly x2: number;
	readonly y2: number;
	move(dx: number, dy: number, angle: number): void;
	putBack(): void;
};

// What asshole mode needs from the page: the grips on screen now.
export type Mischief = { grips(): readonly Grip[] };

// What an antic may read and do of Yap.
export type AnticHost = {
	readonly mover: Mover;
	readonly random: Random;
	readonly world: World;
	readonly mess: Mess;
	readonly shape: Form;
	readonly pointer: Point | undefined;
	particles: Particle[];
	shake: number;
	// A tilt of the whole body, in radians, on top of any other.
	lean: number;
	// How hard an engine runs, 0 to 1, or none.
	engine: number | undefined;
	// How far wheels or a crank have turned.
	roll: number;
	// Says one of `lines`, for `seconds` if given.
	say(lines: readonly string[], seconds?: number): void;
	feel(mood: Mood, seconds?: number): void;
	stretch(amount: number): void;
	// Turns Yap into something else for a while, or back.
	disguise(guise: Form | undefined): void;
	place(point: Point): Point;
	cue(cue: Cue): void;
};

// How Yap's feet go this step: by input at a pace, as on its own, or
// carried by the antic, which moves Yap itself.
export type Step = { input: Input; pace?: number } | "carried";

export type Antic = {
	// One step; nothing when the antic is over.
	update(dt: number): Step | undefined;
	// What Yap holds, in form space.
	draw(draw: Draw): void;
	// Cut short: what Yap holds drops, and what it moved goes back.
	stop(): void;
};

// Whether `at` seconds was passed between `before` and `now`.
export const passed = (before: number, now: number, at: number) =>
	before < at && now >= at;

// How long Yap walks to make room before it gives up and changes anyway.
const ROOM_TIME = 3;

// Walks Yap until it is `half` clear of the window's sides, so a guise that
// wide fits, for at most ROOM_TIME seconds; nothing once there is room.
export const makeRoom = (
	host: AnticHost,
	half: number,
	walked: number,
): Step | undefined => {
	const { x } = host.mover;
	const goal = clamp(x, half, host.world.width - half);
	if (Math.abs(goal - x) < 1 || walked > ROOM_TIME) return undefined;
	return { input: { ...NO_INPUT, x: goal > x ? 1 : -1 } };
};
