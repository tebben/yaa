// Gems that turn up now and then while Yap is played, wherever Yap gets to:
// over a ledge in reach, up to as high as a jump, the air jump and a dash up
// take it, so some need all three, or a wall jump off the window's side. A
// gem bobs, blinks before it goes, and is Yap's when Yap touches it. Units
// are art pixels and seconds.
import { HALF_WIDTH, type Mover } from "../controller.ts";
import { between, type Random } from "../math.ts";
import { HIGH, type Ledge } from "./reach.ts";

export const GEM_TIME = 12;
export const GEM_BLINK = 3;
export const GEM_WORTH = 1;
// How far under the window's top a gem stays, clear of the header.
const GEM_TOP = 14;
// How far around Yap's body a gem is taken, sideways and above its head and
// under its feet: more than Yap's shape, so a near miss counts.
const REACH_SIDE = HALF_WIDTH + 5;
const REACH_UP = 21;
const REACH_DOWN = 4;

export type Gem = { x: number; y: number; age: number };

// A gem at x over `ledge`, from just over it up to HIGH.
export const placeGem = (ledge: Ledge, x: number, random: Random): Gem => ({
	x,
	y: Math.round(Math.max(GEM_TOP, ledge.y - between(random, 6, HIGH))),
	age: 0,
});

// Whether Yap gets the gem.
export const touches = (gem: Gem, m: Mover) =>
	Math.abs(gem.x - m.x) <= REACH_SIDE &&
	gem.y >= m.y - REACH_UP &&
	gem.y <= m.y + REACH_DOWN;
