// Yap leaps up under a grip and tears it off the page, tugging at it first,
// or with no tug headbutting it off, then falls back to its feet with it:
// how the ball games and the skateboard get hold of what they play with.
import { NO_INPUT } from "../controller.ts";
import { oneOf, type Point } from "../math.ts";
import { dust } from "../particles.ts";
import type { AnticHost, Grip, Step } from "./antic.ts";
import type { Cue } from "./cue.ts";
import { BOING } from "./noises.ts";
import { byDistance, leapAt, leapTime, letGo, middleOf } from "./toys.ts";

const CROUCH = 0.3;

// The top of Yap's head in form space, however tall its shape.
export const crownOf = (host: AnticHost) =>
	Math.min(...host.shape.outline.map(([, y]) => y));

// One of the five grips nearest Yap that it can reach `below` them from
// above the floor, if any.
export const reachFor = (
	host: AnticHost,
	grips: readonly Grip[],
	below: number,
): Grip | undefined => {
	const { x, y } = host.mover;
	const near = byDistance(
		grips.filter((grip) => grip.y2 + below < host.world.floor - 2),
		[x, y - below],
	).slice(0, 5);
	return near.length === 0 ? undefined : oneOf(host.random, near);
};

export type Tear = {
	// Yap's feet below the grip's bottom at the top of the leap: its hands
	// reach up to it, or its head.
	readonly below: number;
	// Seconds of tugging before it comes off.
	readonly tug: number;
	readonly rip: Cue;
};

// Yap's steps until it stands again with the thing, then nothing. `carry`
// shows the thing on Yap while it falls, `since` seconds after it came off.
export const snatch = (
	host: AnticHost,
	grip: Grip,
	tear: Tear,
	carry: (since: number) => void,
) => {
	const m = host.mover;
	const [cx] = middleOf(grip);
	const goal: Point = [cx, grip.y2 + tear.below];
	let from: Point = [m.x, m.y];
	let time = 0;
	let t = 0;
	let phase: "crouch" | "leap" | "tug" | "fall" = "crouch";
	m.facing = cx < m.x ? -1 : 1;
	host.stretch(0.3);

	return (dt: number): Step | undefined => {
		t += dt;
		switch (phase) {
			case "crouch":
				if (t < CROUCH) return { input: NO_INPUT };
				from = [m.x, m.y];
				time = leapTime(from, goal);
				phase = "leap";
				t = 0;
				host.stretch(-0.3);
				host.cue(BOING);
				host.particles.push(...dust(host.random, m.x, m.y, 5));
				return "carried";
			case "leap":
				[m.x, m.y] = leapAt(from, goal, t / time);
				m.grounded = false;
				if (t < time) return "carried";
				phase = "tug";
				t = 0;
				host.stretch(0.2);
				return "carried";
			case "tug": {
				const wobble = Math.abs(Math.sin(t * 22)) * 1.5;
				if (t < tear.tug) {
					m.y = goal[1] + wobble;
					grip.move(0, wobble, Math.sin(t * 30) * 0.12);
					return "carried";
				}
				host.cue(tear.rip);
				host.shake = Math.max(host.shake, 3);
				host.particles.push(...dust(host.random, cx, grip.y2, 8));
				letGo(host);
				phase = "fall";
				t = 0;
				carry(0);
				return { input: NO_INPUT };
			}
			case "fall":
				carry(t);
				return m.grounded ? undefined : { input: NO_INPUT };
		}
	};
};
