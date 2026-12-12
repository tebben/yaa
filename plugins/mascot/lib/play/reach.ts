// Where Yap can get to while played: the ledges it fits on, which it reaches
// from the floor by jumping and dropping, and the lifts that take it to the
// rest. A ledge out of reach gets one lift down to the nearest ledge in reach
// under one of its ends, so the window gets no more lifts than it needs.
// Units are art pixels.
import { HALF_WIDTH, SQUEEZED, TUNE } from "../controller.ts";
import type { World } from "../world.ts";

// What Yap can stand on: the floor or a panel's top.
export type Ledge = { x1: number; x2: number; y: number };

// A lift's way up and down at x, between two ledges' heights.
export type Track = { x: number; top: number; bottom: number };

export const LIFT_HALF = 8;
// How high a jump and the air jump take Yap, with room to spare, and how far
// across a gap Yap surely gets.
const CLIMB =
	TUNE.jumpSpeed * TUNE.varJump +
	(TUNE.jumpSpeed ** 2 + TUNE.airJumpSpeed ** 2) / (2 * TUNE.gravity) -
	8;
const ACROSS = 24;
// How high over a ledge Yap surely gets with a dash up on top of that.
export const HIGH = CLIMB + TUNE.dashSpeed * TUNE.dashTime * 0.6;

// The floor and the panels' tops Yap fits on, squeezed under the window's
// top or not, and wide enough to stand on.
const ledgesOf = (world: World): { floor: Ledge; panels: Ledge[] } => ({
	floor: { x1: 0, x2: world.width, y: world.floor },
	panels: world.platforms
		.filter(
			(platform) =>
				platform.moving !== true &&
				platform.y > SQUEEZED &&
				platform.y < world.floor &&
				platform.x2 - platform.x1 >= 2 * HALF_WIDTH + 4,
		)
		.map(({ x1, x2, y }) => ({ x1, x2, y })),
});

// Whether Yap gets from one ledge to another on its own: up by a jump and
// an air jump, or across a short gap and down.
const reaches = (from: Ledge, to: Ledge) =>
	Math.max(0, from.x1 - to.x2, to.x1 - from.x2) <= ACROSS &&
	from.y - to.y <= CLIMB;

// Adds every ledge reached from those reached already.
const spread = (ledges: readonly Ledge[], reached: Set<Ledge>) => {
	let grew = true;
	while (grew) {
		grew = false;
		for (const ledge of ledges) {
			if (reached.has(ledge)) continue;
			if (![...reached].some((from) => reaches(from, ledge))) continue;
			reached.add(ledge);
			grew = true;
		}
	}
};

// The highest ledge in reach under x, below y.
const under = (reached: Set<Ledge>, x: number, y: number) => {
	let found: Ledge | undefined;
	for (const ledge of reached) {
		if (ledge.y <= y || x < ledge.x1 || x > ledge.x2) continue;
		if (found === undefined || ledge.y < found.y) found = ledge;
	}
	return found;
};

// A lift up to `ledge` from the nearest ledge in reach under one of its
// ends, or its middle where it is narrow.
const liftTo = (ledge: Ledge, reached: Set<Ledge>): Track | undefined => {
	const inset = LIFT_HALF + 2;
	const places =
		ledge.x2 - ledge.x1 < 4 * inset
			? [(ledge.x1 + ledge.x2) / 2]
			: [ledge.x1 + inset, ledge.x2 - inset];
	let best: Track | undefined;
	for (const x of places) {
		const below = under(reached, x, ledge.y);
		if (below === undefined) continue;
		if (best === undefined || below.y < best.bottom)
			best = { x: Math.round(x), top: ledge.y, bottom: below.y };
	}
	return best;
};

export type Layout = { ledges: readonly Ledge[]; tracks: readonly Track[] };

// The ledges Yap can get to and the lifts it needs to: the shortest lift to a
// ledge out of reach each time, until none is left out.
export const layOut = (world: World): Layout => {
	const { floor, panels } = ledgesOf(world);
	const reached = new Set([floor]);
	spread(panels, reached);
	const tracks: Track[] = [];
	for (;;) {
		let next: { ledge: Ledge; track: Track } | undefined;
		for (const ledge of panels) {
			if (reached.has(ledge)) continue;
			const track = liftTo(ledge, reached);
			if (
				track !== undefined &&
				(next === undefined ||
					track.bottom - track.top < next.track.bottom - next.track.top)
			)
				next = { ledge, track };
		}
		if (next === undefined) break;
		tracks.push(next.track);
		reached.add(next.ledge);
		spread(panels, reached);
	}
	return { ledges: [...reached], tracks };
};
