// What Yap plays with in the antics that take things off the page: grips
// moved by their middle, the leap up to hang under one, and grips thrown so
// they fall, bounce and lie where they land.
import { HALF_WIDTH, keepInside } from "../controller.ts";
import { clamp, ease, lerp, type Point } from "../math.ts";
import { surfaceBelow, type World } from "../world.ts";
import type { AnticHost, Grip } from "./antic.ts";

const GRAVITY = 700;
// Thrown things land on a bounce faster than this, and lie below it.
const BOUNCE = 140;

export const middleOf = (grip: Grip): Point => [
	(grip.x1 + grip.x2) / 2,
	(grip.y1 + grip.y2) / 2,
];

// Shows the grip with its middle at `at`, turned by `angle`.
export const showAt = (grip: Grip, [x, y]: Point, angle: number) => {
	const [cx, cy] = middleOf(grip);
	grip.move(x - cx, y - cy, angle);
};

// The grips wholly in the window and above its floor, no wider than
// `widest`: an icon or a short label, not a heading across a panel.
export const onScreen = (
	grips: readonly Grip[],
	world: World,
	widest: number,
): Grip[] =>
	grips.filter(
		(grip) =>
			grip.x1 >= 0 &&
			grip.x2 <= world.width &&
			grip.y1 >= 0 &&
			grip.y2 < world.floor &&
			grip.x2 - grip.x1 <= widest &&
			grip.y2 - grip.y1 <= 16,
	);

// The grips nearest `at` first.
export const byDistance = (grips: readonly Grip[], [x, y]: Point): Grip[] => {
	const distance = (grip: Grip) => {
		const [cx, cy] = middleOf(grip);
		return Math.abs(cx - x) + Math.abs(cy - y);
	};
	return [...grips].sort((a, b) => distance(a) - distance(b));
};

// Yap's feet below what it hangs from, as its hands reach up to it.
export const HANG = 20;

// The grips Yap can hang from above the floor.
export const hangable = (grips: readonly Grip[], world: World) =>
	grips.filter((grip) => grip.y2 + HANG < world.floor - 2);

// Where Yap's feet go to hang from a grip.
export const hangFrom = (grip: Grip): Point => [
	(grip.x1 + grip.x2) / 2,
	grip.y2 + HANG,
];

// How long a leap from `from` to `to` takes.
export const leapTime = (from: Point, to: Point) =>
	clamp(Math.hypot(to[0] - from[0], to[1] - from[1]) / 260, 0.45, 0.9);

// Where a leap from `from` to `to` is `k` of the way, 0 to 1: up in an arc
// and down onto it.
export const leapAt = (from: Point, to: Point, k: number): Point => {
	const e = ease(clamp(k, 0, 1));
	const arc = Math.min(60, Math.abs(to[1] - from[1]) * 0.4 + 24);
	return [
		lerp(from[0], to[0], e),
		lerp(from[1], to[1], e) - Math.sin(e * Math.PI) * arc,
	];
};

// Lets go of Yap where the antic carried it, to fall on its own feet from
// there: whole pixels, inside the window, moving at vx, vy.
export const letGo = (host: AnticHost, vx = 0, vy = 0) => {
	const m = host.mover;
	host.lean = 0;
	m.x = Math.round(m.x);
	keepInside(m, host.world);
	m.y = Math.round(m.y);
	m.rx = 0;
	m.ry = 0;
	m.vx = vx;
	m.vy = vy;
	m.grounded = false;
};

// A grip thrown about the window, by its middle.
export type Flight = {
	readonly grip: Grip;
	x: number;
	y: number;
	vx: number;
	vy: number;
	angle: number;
	spin: number;
	lying: boolean;
};

export const fling = (
	grip: Grip,
	[x, y]: Point,
	vx: number,
	vy: number,
	spin: number,
): Flight => ({ grip, x, y, vx, vy, angle: 0, spin, lying: false });

// Moves a thrown grip on: it falls, bounces off the window's sides and what
// it lands on, and lies flat, or upside down, once slow. Whether it hit
// something this step, to sound.
export const fly = (flight: Flight, dt: number, world: World): boolean => {
	if (flight.lying) return false;
	const half = (flight.grip.y2 - flight.grip.y1) / 2;
	const top = Math.round(flight.y + half);
	flight.vy += GRAVITY * dt;
	flight.x += flight.vx * dt;
	flight.y += flight.vy * dt;
	flight.angle += flight.spin * dt;
	let hit = false;
	const inside = clamp(flight.x, HALF_WIDTH, world.width - HALF_WIDTH);
	if (inside !== flight.x) {
		flight.x = inside;
		flight.vx *= -0.5;
		hit = true;
	}
	const surface =
		flight.vy > 0 ? surfaceBelow(world, flight.x, top) : world.floor;
	if (flight.vy >= 0 && flight.y + half >= surface) {
		flight.y = surface - half;
		if (flight.vy > BOUNCE) {
			flight.vy *= -0.35;
			flight.vx *= 0.6;
			flight.spin *= 0.5;
		} else {
			flight.lying = true;
			flight.angle = Math.round(flight.angle / Math.PI) * Math.PI;
		}
		hit = true;
	}
	showAt(flight.grip, [flight.x, flight.y], flight.angle);
	return hit;
};
