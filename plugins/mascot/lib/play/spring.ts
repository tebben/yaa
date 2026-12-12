// A trampoline that turns up now and then while Yap is played: it drops onto
// a ledge, and Yap landing on it is thrown high, three times, a light going
// out for each; then it folds away. Left alone it lies a while and blinks
// out. Units are art pixels and seconds.
import { surfaceBelow, type World } from "../world.ts";
import type { Ledge } from "./reach.ts";

export const SPRING_HALF = 8;
export const SPRING_TALL = 7;
export const SPRING_BOUNCES = 3;
// How fast it throws Yap up, more than twice as fast as a jump.
export const SPRING_SPEED = 540;
const DROP = 40;
const GRAVITY = 600;
export const SPRING_TIME = 25;
export const BLINK_TIME = 3;
// How long it springs back after a bounce, and after the last, folds away.
export const SPRUNG_TIME = 0.25;
export const FOLD_TIME = 0.4;

export type Spring = {
	x: number;
	y: number;
	vy: number;
	landed: boolean;
	age: number;
	// Bounces it has left.
	left: number;
	// Seconds since it last threw Yap, once it has.
	sprung: number | undefined;
};

// A trampoline dropping onto `ledge` at x.
export const dropSpring = (ledge: Ledge, x: number): Spring => ({
	x,
	y: ledge.y - DROP,
	vy: 0,
	landed: false,
	age: 0,
	left: SPRING_BOUNCES,
	sprung: undefined,
});

// Whether it can throw Yap now.
export const ready = (spring: Spring) =>
	spring.landed &&
	spring.left > 0 &&
	(spring.sprung === undefined || spring.sprung >= SPRUNG_TIME);

// Throws Yap: one bounce fewer.
export const spring = (each: Spring) => {
	each.left -= 1;
	each.sprung = 0;
};

// Moves it on by `dt`; whether it is still about.
export const moveSpring = (each: Spring, world: World, dt: number) => {
	each.age += dt;
	if (each.sprung !== undefined) each.sprung += dt;
	if (each.left === 0) return (each.sprung ?? 0) < SPRUNG_TIME + FOLD_TIME;
	const top = Math.round(each.y);
	const surface = surfaceBelow(world, each.x, top);
	// It falls when it is dropped, and when its panel moves away.
	if (each.landed && surface === top) return each.age < SPRING_TIME;
	each.landed = false;
	each.vy += GRAVITY * dt;
	each.y += each.vy * dt;
	if (each.y >= surface) {
		each.y = surface;
		each.vy = 0;
		each.landed = true;
	}
	return each.age < SPRING_TIME;
};
