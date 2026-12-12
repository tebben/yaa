// Juggling: Yap rips three icons off the page and juggles them in arcs over
// its head, faster and faster, showing off with shouts, until it fumbles:
// the last one goes up too high and comes down on its head, the others fall
// about, and Yap stands there dizzy while they lie, then they glide back.
import { NO_INPUT } from "../controller.ts";
import { between, clamp, lerp, oneOf, type Point, TAU } from "../math.ts";
import { dust } from "../particles.ts";
import { type AnticHost, type AnticStart, type Grip, passed } from "./antic.ts";
import { type Cue, hiss, tone } from "./cue.ts";
import { RIP } from "./noises.ts";
import {
	byDistance,
	type Flight,
	fling,
	fly,
	middleOf,
	onScreen,
	showAt,
} from "./toys.ts";

const SAID = {
	start: [
		"Watch and learn.",
		"I learned this at clown college.",
		"Hold my icons.",
		"Your UI is my circus now.",
		"Multitasking. Unlike your event loop.",
		"Three threads, zero locks.",
		"Concurrency, the easy way.",
	],
	show: [
		"I could do this blindfolded.",
		"Are you not entertained?!",
		"Faster than your CI!",
		"Async, baby!",
		"Clap, you fool!",
		"I should be paid more than you.",
	],
	bonk: [
		"OW. Race condition.",
		"Who threw that?!",
		"Deadlock. In my skull.",
		"That was a feature.",
		"I saw seven of those.",
		"Uncaught exception. To the face.",
		"Nobody saw that. Right?",
		"My head is not a catch block.",
	],
};

const SHOUTS = [
	"WATCH THIS!",
	"TOO EASY!",
	"FASTER!",
	"NO HANDS!",
	"GENIUS!",
	"LOOK MA!",
] as const;

const FIRST = 0.2;
const EVERY = 0.3;
const TUG = 0.15;
const TO_HAND = 0.45;
const JUGGLE = 4.8;
// Cycles a second, from slow to showing off.
const RATE = [0.7, 1.8] as const;
const SHOW_AT = [1.2, 3.1] as const;
// The share of a cycle the high throw takes; the low pass back is quicker.
const HIGH = 0.62;
const HEIGHT = 34;
const PASS = 4;
// The fumble: how long the last one takes to come down on Yap's head, and
// how long it all lies after.
const COMING = 0.8;
const LIE = 1.5;
const BACK = 0.7;
const MOST_LYING = 2.5;
const GRAVITY = 700;

const CATCH: Cue = [tone("pulse12", 880, 0, 0.04, 0.05)];
const CATCH_LOW: Cue = [tone("pulse12", 660, 0, 0.04, 0.05)];

// A short fanfare with each show-off shout.
const TA_DA: Cue = [
	tone("pulse25", 523, 0, 0.12, 0.07),
	tone("pulse25", 659, 0.1, 0.12, 0.07),
	tone("pulse25", 784, 0.2, 0.3, 0.08, undefined, 0.03),
];

const WHOOPS: Cue = [tone("sine", 500, 0, 0.6, 0.08, 1400)];

const BONK: Cue = [
	tone("sine", 520, 0, 0.3, 0.25, 110),
	tone("triangle", 1300, 0, 0.07, 0.08),
	hiss(0, 0.15, 0.09, "bandpass", 1800),
	// Birds round its head.
	tone("sine", 2200, 0.35, 0.08, 0.04, 2800),
	tone("sine", 2200, 0.5, 0.08, 0.04, 2800),
	tone("sine", 2200, 0.65, 0.08, 0.04, 2800),
];

// Icons before labels, the nearest first.
const pickBalls = (host: AnticHost, grips: readonly Grip[]) => {
	const m = host.mover;
	const near = byDistance(onScreen(grips, host.world, 60), [m.x, m.y - 30]);
	const icons = near.filter((grip) => grip.x2 - grip.x1 <= 16);
	return [...icons, ...near.filter((grip) => !icons.includes(grip))].slice(
		0,
		3,
	);
};

export const juggle: AnticStart = (host, grips) => {
	const balls = pickBalls(host, grips);
	if (balls.length < 3) return undefined;
	const m = host.mover;
	if (host.pointer !== undefined) m.facing = host.pointer[0] < m.x ? -1 : 1;
	const start = FIRST + (balls.length - 1) * EVERY + TUG + TO_HAND + 0.1;
	const fumbleAt = start + JUGGLE;
	let t = 0;
	let phase = 0;
	let throws = 0;
	const flights: Flight[] = [];
	let coming: { ball: Grip; from: Point; vx: number; vy: number } | undefined;
	let bonked = -1;
	let lying = -1;
	let putBack = false;
	host.say(SAID.start);
	host.feel("happy", fumbleAt);

	// The hands it throws from and catches in, either side, in form space.
	const right = (): Point => [11, host.shape.hand[1] - 2];
	const left = (): Point => [-11, host.shape.hand[1] - 2];
	const head = () => host.place([0, -20]);
	const shoutAt = (): Point => {
		const [x, y] = host.place([0, right()[1] - HEIGHT]);
		return [x, Math.max(4, y - 24)];
	};

	// Where a ball is `p` cycles in: up high from the right hand over to the
	// left, then a quick low pass back.
	const along = (p: number): Point => {
		const [rx, ry] = right();
		const [lx] = left();
		const f = p - Math.floor(p);
		if (f < HIGH) {
			const u = f / HIGH;
			return [lerp(rx, lx, u), ry - 4 * HEIGHT * u * (1 - u)];
		}
		const u = (f - HIGH) / (1 - HIGH);
		return [lerp(lx, rx, u), ry - 4 * PASS * u * (1 - u)];
	};

	// Each ball torn off in turn and flung to the right hand to wait there.
	const summon = (before: number) => {
		const hand = host.place(right());
		for (const [k, ball] of balls.entries()) {
			const from = FIRST + k * EVERY;
			const u = t - from;
			if (passed(before - from, u, 0)) {
				host.cue(RIP);
				host.stretch(0.12);
				host.particles.push(
					...dust(host.random, middleOf(ball)[0], ball.y2, 3),
				);
			}
			if (u < 0) continue;
			if (u < TUG) {
				ball.move(Math.sin(u * 90), 0, Math.sin(u * 70) * 0.15);
				continue;
			}
			const k2 = clamp((u - TUG) / TO_HAND, 0, 1);
			const [fx, fy] = middleOf(ball);
			showAt(
				ball,
				[
					lerp(fx, hand[0], k2),
					lerp(fy, hand[1] - k * 2, k2) - Math.sin(k2 * Math.PI) * 24,
				],
				(1 - k2) * TAU,
			);
		}
	};

	const juggling = (s: number, dt: number) => {
		const k = clamp(s / JUGGLE, 0, 1);
		phase += lerp(RATE[0], RATE[1], k ** 1.5) * dt;
		for (const [n, ball] of balls.entries()) {
			const p = phase - n / balls.length;
			if (p < 0) {
				showAt(ball, host.place([right()[0], right()[1] - n * 2]), 0);
				continue;
			}
			showAt(ball, host.place(along(p)), p * TAU * 1.5);
		}
		// A catch each time a ball reaches a hand.
		const caught = Math.floor(phase * 2);
		if (caught !== throws) {
			throws = caught;
			host.cue(caught % 2 === 0 ? CATCH : CATCH_LOW);
			host.stretch(0.05);
		}
	};

	// The fumble: the ball nearest the right hand goes up too high, aimed at
	// Yap's head; the others fall where they are.
	const fumble = () => {
		const [hx, hy] = host.place(right());
		const ballAt = (ball: Grip) =>
			host.place(
				along(Math.max(0, phase - balls.indexOf(ball) / balls.length)),
			);
		const fromHand = (ball: Grip) => {
			const [x, y] = ballAt(ball);
			return Math.hypot(x - hx, y - hy);
		};
		const last = [...balls].sort((a, b) => fromHand(a) - fromHand(b))[0];
		const [headX, headY] = head();
		for (const ball of balls) {
			const [x, y] = ballAt(ball);
			if (ball === last)
				coming = {
					ball,
					from: [x, y],
					vx: (headX - x) / COMING,
					vy: (headY - y - 0.5 * GRAVITY * COMING * COMING) / COMING,
				};
			else
				flights.push(
					fling(
						ball,
						[x, y],
						oneOf(host.random, [-1, 1]) * between(host.random, 60, 120),
						-between(host.random, 90, 160),
						between(host.random, -10, 10),
					),
				);
		}
		host.cue(WHOOPS);
		host.feel("sad", COMING);
	};

	// Up too high and straight down onto the head, through anything between.
	const comeDown = (s: number) => {
		if (coming === undefined) return;
		const [x, y] = coming.from;
		showAt(
			coming.ball,
			[x + coming.vx * s, y + coming.vy * s + 0.5 * GRAVITY * s * s],
			s * 14,
		);
	};

	const bonk = () => {
		const [x, y] = head();
		if (coming !== undefined)
			flights.push(
				fling(
					coming.ball,
					[x, y],
					-m.facing * between(host.random, 50, 90),
					-between(host.random, 140, 180),
					14,
				),
			);
		host.cue(BONK);
		host.shake = Math.max(host.shake, 3.5);
		host.stretch(-0.35);
		host.feel("dizzy", 3.5);
		host.say(SAID.bonk);
		host.mess.shout("BONK!", x, Math.max(4, y - 30));
		host.particles.push(...dust(host.random, x, y, 6));
	};

	const giveBack = () => {
		if (putBack) return;
		putBack = true;
		for (const ball of balls) ball.putBack();
	};

	return {
		update(dt) {
			const before = t;
			t += dt;
			if (t < start) {
				summon(before);
				return { input: NO_INPUT };
			}
			if (t < fumbleAt) {
				const s = t - start;
				juggling(s, dt);
				for (const at of SHOW_AT)
					if (passed(s - dt, s, at)) {
						const [x, y] = shoutAt();
						host.mess.shout(oneOf(host.random, SHOUTS), x, y);
						host.cue(TA_DA);
						host.say(SAID.show);
						host.stretch(0.2);
					}
				return { input: NO_INPUT };
			}
			if (passed(before, t, fumbleAt)) fumble();
			for (const flight of flights) fly(flight, dt, host.world);
			const s = t - fumbleAt;
			if (bonked < 0) {
				comeDown(s);
				host.lean = -0.2 * m.facing * clamp(s / 0.3, 0, 1);
				if (s >= COMING) {
					bonked = s;
					host.lean = 0;
					bonk();
				}
				return { input: NO_INPUT };
			}
			if (
				lying < 0 &&
				(flights.every((flight) => flight.lying) || s - bonked > MOST_LYING)
			)
				lying = s;
			if (lying < 0 || s - lying < LIE) return { input: NO_INPUT };
			giveBack();
			return s - lying < LIE + BACK ? { input: NO_INPUT } : undefined;
		},
		draw() {},
		stop() {
			host.lean = 0;
			giveBack();
		},
	};
};
