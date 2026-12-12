// Yap's moves besides running about: the idle animations each form has, the
// nap, each form's special move, and the hearts it loses when it is hurt.
// The timings and curves here; Yap plays them.
import type { FormId } from "./forms.ts";
import { clamp, ease, lerp, type Point } from "./math.ts";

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
// How long the afterimages of Yap a dash leaves last and how far apart in
// time, so each reads on its own, and how still everything holds as it
// sets off, so it reads as a burst.
export const ECHO_LIFE = 0.24;
export const ECHO_GAP = 0.03;
export const DASH_FREEZE = 0.033;

export const MAX_HEARTS = 5;
// How long Yap lies fainted before it comes back as the drop.
export const FAINT_TIME = 2.6;
export const LASH_TIME = 0.5;
// The lash flicks back for a moment only, so it hits from the press: it
// cracks at LASH_CRACK, and its tip trails light and hits between
// LASH_HITS.
const LASH_BACK = 0.02;
export const LASH_CRACK = 0.08;
export const LASH_HITS = [0.02, 0.32] as const;
// How long a bitten Yap cannot be bitten again, and how hard a bite knocks
// it away and up, in art pixels a second.
export const GUARD = 1.2;
export const KNOCK = [170, 150] as const;

// Where a special move hits, in the world: everything within `r` of the line
// from `a` to `b`, which is a point for something that does not sweep.
export type Strike = { a: Point; b: Point; r: number };

// How far a point is from a strike's line.
export const reach = ({ a, b }: Strike, [x, y]: Point) => {
	const dx = b[0] - a[0];
	const dy = b[1] - a[1];
	const length = dx * dx + dy * dy;
	const k =
		length === 0
			? 0
			: clamp(((x - a[0]) * dx + (y - a[1]) * dy) / length, 0, 1);
	return Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k);
};
// The viking pulls the axe back over its shoulder this long before it throws.
export const WIND_UP = 0.24;
export const CHARGE_TIME = 0.85;
// The dino plants its feet and lowers its head this long before it goes.
export const CHARGE_WIND = 0.1;
// How long everything stops when a blow lands: a special move's, a slam's,
// and a stomp's, shorter so a bounce stays quick.
export const HITSTOP = 0.05;
export const STOMP_STOP = 0.034;
// Seconds before each form can do its special move again.
export const COOLDOWN: Readonly<Record<FormId, number>> = {
	drop: 0.45,
	viking: 0.3,
	dino: 1.05,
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

// Where a lash is `tau` seconds in, from `back` through `forward` to its
// crack, then settling from `forward` as `after` says.
const lashing = (
	tau: number,
	back: number,
	forward: number,
	after: (since: number) => number,
) => {
	if (tau <= 0) return 0;
	if (tau < LASH_BACK) return back * ease(tau / LASH_BACK);
	if (tau < LASH_CRACK)
		return lerp(
			back,
			forward,
			ease((tau - LASH_BACK) / (LASH_CRACK - LASH_BACK)),
		);
	return forward * after(tau - LASH_CRACK);
};

// The whip's angle `tau` seconds into the move: a flick back, then lashed
// forward past straight, then ringing out.
export const lashAngle = (tau: number) =>
	lashing(
		tau,
		-0.6,
		2.4,
		(since) => Math.exp(-since * 7) * Math.cos(since * 20),
	);

// How far the drop leans into its whip `tau` seconds in: back with the
// flick, then forward as it cracks, settling after.
export const lashLean = (tau: number) =>
	lashing(tau, -0.08, 0.16, (since) => Math.exp(-since * 9));

// How far a shockwave has spread and how bright it still is, `age` seconds
// in: fast at first, thinning as it goes.
export const shockwave = (age: number) => {
	const left = 1 - age / RING_LIFE;
	return { radius: 3 + 70 * (1 - left * left), alpha: left ** 1.5 };
};
