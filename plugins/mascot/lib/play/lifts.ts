// A lift: a small platform on a track between two ledges' heights. It comes
// to the ledge Yap is nearer; once Yap stands on it a moment it takes Yap to
// the other end, and waits there until Yap steps off. Units are art pixels.
import { HALF_WIDTH, type Mover } from "../controller.ts";
import { approach } from "../math.ts";
import type { Platform } from "../world.ts";
import { LIFT_HALF, type Track } from "./reach.ts";

const SPEED = 60;
// How long Yap stands on a lift before it goes.
const BOARD = 0.35;

export type Lift = {
	track: Track;
	y: number;
	// Where it is going.
	goal: number;
	// How long Yap has stood on it at a stop.
	boarded: number;
	// It took Yap here, and waits until Yap steps off.
	arrived: boolean;
};

export const lift = (track: Track): Lift => ({
	track,
	y: track.bottom,
	goal: track.bottom,
	boarded: 0,
	arrived: false,
});

export const platformOf = (lift: Lift): Platform => ({
	x1: lift.track.x - LIFT_HALF,
	x2: lift.track.x + LIFT_HALF,
	y: Math.round(lift.y),
	moving: true,
});

// Whether Yap stands on the lift.
export const carries = (lift: Lift, m: Mover) => {
	const { x1, x2, y } = platformOf(lift);
	return (
		m.grounded && m.y === y && m.x + HALF_WIDTH > x1 && m.x - HALF_WIDTH < x2
	);
};

// Moves the lift on by `dt`, with Yap on it or with Yap's feet at `feet`;
// how many whole pixels it moved, to move Yap with it.
export const moveLift = (
	lift: Lift,
	dt: number,
	riding: boolean,
	feet: number,
): number => {
	const { top, bottom } = lift.track;
	const before = Math.round(lift.y);
	if (!riding) {
		lift.boarded = 0;
		lift.arrived = false;
		lift.goal = Math.abs(feet - top) < Math.abs(feet - bottom) ? top : bottom;
	} else if (lift.y === lift.goal && !lift.arrived) {
		lift.boarded += dt;
		if (lift.boarded >= BOARD) {
			lift.goal = lift.goal === top ? bottom : top;
			lift.boarded = 0;
			lift.arrived = true;
		}
	}
	lift.y = approach(lift.y, lift.goal, SPEED * dt);
	return Math.round(lift.y) - before;
};
