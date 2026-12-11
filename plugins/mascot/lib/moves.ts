// Yap's moves besides running about: the idle animations each form has, the
// nap, each form's special move, and the hearts it loses when it is hurt.
// The timings and curves here; Yap plays them.
import type { FormId } from "./forms.ts";
import { ease, lerp, type Point } from "./math.ts";

export type ActKind = "sway" | "shake" | "toss" | "roar" | "chase" | "sleep";

// The idle animations each form has, besides the nap.
export const FIDGETS: Readonly<Record<FormId, readonly ActKind[]>> = {
	drop: ["sway", "shake"],
	viking: ["toss"],
	dino: ["roar", "chase"],
};

export const SPECIALS: Readonly<Record<FormId, string>> = {
	drop: "Curl whip",
	viking: "Axe throw",
	dino: "Charge",
};

export const ACT_LENGTH: Readonly<Record<ActKind, number>> = {
	sway: 3.4,
	shake: 1.1,
	toss: 1.7,
	roar: 1.5,
	chase: 2.6,
	sleep: Number.POSITIVE_INFINITY,
};

// An idle animation under way; `miss` decides up front whether a toss lands
// on the viking's head.
export type Act = { kind: ActKind; t: number; miss: boolean };

// The viking's thrown axe, in the world: it spins out, sticks, and flies
// back. A miss bonks Yap and drops to the floor, from where it comes back
// once more and is caught.
export type ThrownAxe = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	dir: 1 | -1;
	angle: number;
	phase: "fly" | "stuck" | "back" | "fall" | "lying";
	missed: boolean;
	t: number;
	travelled: number;
};

// A ring of light: a full one is a shockwave all around, flat along the
// surface for a slam; the others are arcs ahead, as of a roar.
export type Ring = {
	x: number;
	y: number;
	age: number;
	full: boolean;
	flat: boolean;
};

// A glowing afterimage, of the whip's tip or the thrown axe's edge.
export type Ghost = { x: number; y: number; age: number };

export const RING_LIFE = 0.9;
export const GHOST_LIFE = 0.22;

export const MAX_HEARTS = 5;
// How long Yap lies fainted before it comes back as the drop.
export const FAINT_TIME = 2.6;
export const LASH_TIME = 0.6;
// The viking pulls the axe back over its shoulder this long before it throws.
export const WIND_UP = 0.24;
export const CHARGE_TIME = 0.85;
// Seconds before each form can do its special move again.
export const COOLDOWN: Readonly<Record<FormId, number>> = {
	drop: 0.75,
	viking: 0.5,
	dino: 1.3,
};
// Where the drop's curl bends from, in form space, how long it is, and its
// tip.
export const CURL_ROOT: Point = [0.4, -11.4];
export const CURL_LENGTH = 9.6;
export const CURL_TIP: Point = [2.5, -20.4];
// When the sway snaps forward.
export const SWAY_SNAP = 2.56;

// The sway: two slow swings, a lean back, then a snap forward that sends out
// a shockwave, ringing out after.
export const swayAngle = (tau: number) => {
	if (tau <= 0) return 0;
	if (tau < 2.2) return 0.5 * Math.min(1, tau / 0.5) * Math.sin(2.4 * tau);
	if (tau < 2.5)
		return lerp(0.5 * Math.sin(2.4 * 2.2), -0.9, ease((tau - 2.2) / 0.3));
	if (tau < 2.62) return lerp(-0.9, 1.5, ease((tau - 2.5) / 0.12));
	const after = tau - 2.62;
	return 1.5 * Math.exp(-after * 6) * Math.cos(after * 14);
};

// The whip's angle `tau` seconds into the move: back, then lashed forward
// past straight, then ringing out.
export const lashAngle = (tau: number) => {
	if (tau <= 0) return 0;
	if (tau < 0.14) return -1.15 * ease(tau / 0.14);
	if (tau < 0.26) return lerp(-1.15, 2.4, ease((tau - 0.14) / 0.12));
	const after = tau - 0.26;
	return 2.4 * Math.exp(-after * 7) * Math.cos(after * 20);
};

// How far a shockwave has spread and how bright it still is, `age` seconds
// in: fast at first, thinning as it goes.
export const shockwave = (age: number) => {
	const left = 1 - age / RING_LIFE;
	return { radius: 3 + 70 * (1 - left * left), alpha: left ** 1.5 };
};
