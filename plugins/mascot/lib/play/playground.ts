// What there is to play with while the player has Yap: bugs that come out on
// the ledges Yap can get to, which bite, and which Yap squashes by landing on
// them or strikes with its special move or a slam's shockwave; a trampoline
// now and then; gems wherever Yap gets to; and lifts up to the ledges a jump
// does not reach. A blow that lands holds everything still for a few frames.
// Gems score a point and bugs more, more while a combo runs, and bugs come
// faster, more of them and quicker as a run goes on. A run ends when Yap is
// given back, or faints, which shows a game over until the player starts
// again; its score goes against the best. It runs Yap's steps, so it can
// carry Yap on a lift and see what Yap landed on. Units are art pixels and
// seconds.

import { BOING, COMBO, CRACK, GEM } from "../antics/noises.ts";
import {
	HALF_WIDTH,
	type Input,
	type MoveEvent,
	NO_INPUT,
} from "../controller.ts";
import { LINES } from "../lines.ts";
import { between, type Point, type Random } from "../math.ts";
import { FAINT_TIME, HITSTOP, reach, STOMP_STOP } from "../moves.ts";
import { dust } from "../particles.ts";
import type { World } from "../world.ts";
import type { Yap } from "../yap.ts";
import { type Bit, type Burst, burst, moveBits } from "./bits.ts";
import {
	alive,
	BUG_KINDS,
	type Bug,
	type BugKind,
	backOff,
	bites,
	halves,
	hatch,
	hit,
	hittable,
	moveBug,
	sizeOf,
	spiky,
	worthOf,
} from "./bugs.ts";
import { GEM_TIME, GEM_WORTH, type Gem, placeGem, touches } from "./gems.ts";
import { carries, type Lift, lift, moveLift, platformOf } from "./lifts.ts";
import { POP, SQUISH, WHACK } from "./noises.ts";
import { type Ledge, layOut } from "./reach.ts";
import {
	dropSpring,
	moveSpring,
	ready,
	SPRING_HALF,
	SPRING_SPEED,
	SPRING_TALL,
	type Spring,
	spring,
} from "./spring.ts";
import { CONFETTI, SPARKLE, SPRING_BITS, shellOf } from "./sprites.ts";

const FIRST_BUG = 2.5;
const BUG_GAP = [3.5, 8] as const;
const SPRING_GAP = [14, 30] as const;
const FIRST_GEM = 3;
const GEM_GAP = [4, 8] as const;
const MOST_GEMS = 3;
// How long the points a bug scores rise over it.
export const POPUP_TIME = 0.9;
// How long a combo waits for the next bug or gem before it ends, and how
// long one has to be to be cheered as it ends.
export const COMBO_TIME = 5;
const BIG_COMBO = 5;
// After a faint, how long until the game over shows, and until Enter starts
// a new run: once Yap is back on its feet.
export const OVER_SHOWS = 0.9;
export const OVER_READY = FAINT_TIME + 0.4;
// What is flung about: a bug's shell, falling; a gem's sparkle all round;
// a trampoline's bits, up; confetti for a combo.
const SHELL_BURST: Burst = {
	count: 14,
	colours: [],
	speed: [60, 170],
	life: [0.45, 0.9],
	gravity: 520,
	lift: 0.5,
	big: 0.35,
};
const SPARKLE_BURST: Burst = {
	count: 16,
	colours: SPARKLE,
	speed: [50, 120],
	life: [0.25, 0.5],
	gravity: 0,
	lift: 0,
	big: 0.2,
};
const BOING_BURST: Burst = {
	count: 10,
	colours: SPRING_BITS,
	speed: [40, 120],
	life: [0.3, 0.6],
	gravity: 400,
	lift: 0.8,
	big: 0.3,
};
const DRIP_BURST: Burst = {
	count: 1,
	colours: [],
	speed: [5, 20],
	life: [0.4, 0.7],
	gravity: 300,
	lift: 0,
	big: 0.4,
};
const CONFETTI_BURST: Burst = {
	count: 24,
	colours: CONFETTI,
	speed: [60, 180],
	life: [0.6, 1.1],
	gravity: 260,
	lift: 0.6,
	big: 0.5,
};
// What a combo of `count` bugs and gems multiplies points by: one more
// every third, up to five.
export const multiplier = (count: number) =>
	Math.min(5, 1 + Math.floor(count / 3));

// How hard a run is `seconds` in: every half minute a level more, with bugs
// coming more often, more of them at once, moving faster, and the harder
// kinds, which score more, more common, until the last level, where
// everything is at its hardest. A half only comes of a merge conflict.
const LAST_LEVEL = 10;
export const challenge = (seconds: number) => {
	const level = Math.min(Math.floor(seconds / 30), LAST_LEVEL);
	const more = (from: number, by: number, most = 1) =>
		Math.min(most, from + by * level);
	return {
		level,
		gap: Math.max(0.25, 0.85 ** level),
		most: Math.min(3 + level, 10),
		pace: Math.min(1 + 0.08 * level, 1.8),
		odds: {
			beetle: 1,
			flea: more(0.4, 0.2),
			fly: more(0.2, 0.2),
			flaky: more(0.3, 0.15),
			leak: more(0.15, 0.1, 0.6),
			null: more(0.1, 0.15, 0.8),
			conflict: more(0.15, 0.1, 0.7),
			half: 0,
		} satisfies Record<BugKind, number>,
	};
};

// Points a bug or a gem scored, rising where it was, big when a combo
// multiplied them.
export type Popup = {
	x: number;
	y: number;
	text: string;
	age: number;
	big: boolean;
};
// How far below the window's top each turns up: a bug where Yap stands up
// straight to meet it, not squeezed, and the tall ones more; a flier where
// it hovers over Yap's head; a trampoline where it has room to throw Yap; a
// gem over a ledge with room for it under the header.
const ROOM: Readonly<Record<BugKind | "spring" | "gem", number>> = {
	beetle: 24,
	flea: 24,
	fly: 44,
	leak: 30,
	null: 48,
	flaky: 26,
	conflict: 28,
	half: 24,
	spring: 60,
	gem: 24,
};
// How far from Yap a bug, a trampoline or a gem turns up, at least.
const AWAY = 48;
// How fast a bug Yap lands on throws it up.
const STOMP = 230;
// How far along its surface a slam's shockwave strikes bugs.
const SHOCK = 32;
// How tall Yap is to a bug that touches it.
const BODY = 14;

// Where Yap's feet were before its step, and how fast they went.
type Before = { y: number; vy: number };

// Whether Yap came down this step onto a top at `top`, `half` either side of x.
const cameDown = (yap: Yap, before: Before, x: number, top: number, half = 0) =>
	before.vy > 0 &&
	before.y <= top + 1 &&
	yap.mover.y >= top &&
	Math.abs(yap.mover.x - x) < HALF_WIDTH + half;

// Whether Yap came down on a bug: falling, its feet over the bug's middle
// the step before and down to its top now, and over it, with a little to
// spare either side, so a stomp that looks like one counts.
const stomps = (yap: Yap, before: Before, bug: Bug) => {
	const { half, tall } = sizeOf(bug);
	return (
		before.vy > 0 &&
		before.y <= bug.y - tall / 2 &&
		yap.mover.y >= bug.y - tall &&
		Math.abs(yap.mover.x - bug.x) < HALF_WIDTH + half + 2
	);
};

// The best score so far, and what to do when a run beats it.
export type Best = { best: number; beaten(score: number): void };

// A run that ended in a faint: what it scored, whether that beat the best,
// and the seconds since.
export type Over = { score: number; newBest: boolean; age: number };

export class Playground {
	bugs: Bug[] = [];
	springs: Spring[] = [];
	gems: Gem[] = [];
	lifts: Lift[] = [];
	popups: Popup[] = [];
	bits: Bit[] = [];
	score = 0;
	// Bugs and gems got with no more than COMBO_TIME between them, and how
	// long the combo waits for the next.
	combo = 0;
	comboLeft = 0;
	// Seconds into the run, which sets how hard it is.
	played = 0;
	// The game over, until the player starts a new run.
	over: Over | undefined;
	private readonly random: Random;
	private readonly record: Best;
	private base: World;
	private ledges: readonly Ledge[] = [];
	private bugIn = FIRST_BUG;
	private springIn: number;
	private gemIn = FIRST_GEM;

	constructor(world: World, random: Random, record: Best) {
		this.random = random;
		this.record = record;
		this.base = world;
		this.springIn = between(random, ...SPRING_GAP);
		this.setWorld(world);
	}

	get best() {
		return this.record.best;
	}

	get level() {
		return challenge(this.played).level;
	}

	// The panels moved: the ledges in reach and the lifts follow. A lift whose
	// track stays where it was keeps going.
	setWorld(world: World) {
		this.base = world;
		const { ledges, tracks } = layOut(world);
		this.ledges = ledges;
		this.lifts = tracks.map(
			(track) =>
				this.lifts.find(
					({ track: was }) =>
						was.x === track.x &&
						was.top === track.top &&
						was.bottom === track.bottom,
				) ?? lift(track),
		);
	}

	// One step of Yap's, with the lifts moving it and what it meets.
	step(dt: number, yap: Yap, input: Input): readonly MoveEvent[] {
		// A blow that landed holds everything still a moment.
		if (yap.stopped) return yap.update(dt, input);
		const m = yap.mover;
		for (const each of this.lifts) {
			const riding = yap.state === "normal" && carries(each, m);
			const moved = moveLift(each, dt, riding, m.y);
			if (riding) m.y += moved;
		}
		yap.setWorld({
			...this.base,
			platforms: [...this.base.platforms, ...this.lifts.map(platformOf)],
		});
		const before: Before = { y: m.y, vy: m.vy };
		// Over, Yap stands about until the player starts again.
		const over = this.over;
		const events = yap.update(dt, over === undefined ? input : NO_INPUT);
		this.bits = moveBits(this.bits, dt);
		for (const popup of this.popups) {
			popup.age += dt;
			popup.y -= 14 * dt;
		}
		this.popups = this.popups.filter((popup) => popup.age < POPUP_TIME);
		if (over !== undefined) {
			over.age += dt;
			return events;
		}
		this.played += dt;
		this.comboLeft = Math.max(0, this.comboLeft - dt);
		if (this.combo > 0 && this.comboLeft === 0) this.endCombo(yap);
		this.turnUp(dt, yap);
		this.meetBugs(dt, yap, before, events);
		this.meetSprings(dt, yap, before);
		this.meetGems(dt, yap);
		// Fainting ends the run in a game over.
		if (yap.fainted > 0) {
			this.over = {
				score: this.score,
				newBest: this.score > this.record.best,
				age: 0,
			};
			this.end(yap);
		}
		return events;
	}

	// Starts a new run from the game over, once it is ready; whether it did.
	again(yap: Yap) {
		if (this.over === undefined || this.over.age < OVER_READY) return false;
		this.over = undefined;
		this.springIn = between(this.random, ...SPRING_GAP);
		const [x, y] = yap.crown();
		yap.mess.shout("GO!", x, y - 12);
		this.fling(x, y, CONFETTI_BURST);
		yap.cue(COMBO);
		return true;
	}

	// The run ends, as Yap faints or is given back: its score against the
	// best, and what is about goes in a puff. A faint shows the game over
	// meanwhile.
	end(yap: Yap) {
		if (this.score > this.record.best) {
			this.record.beaten(this.score);
			const [x, y] = yap.crown();
			yap.mess.shout("NEW BEST!", x, y - 12);
			yap.say(LINES.newBest);
		}
		for (const bug of this.bugs)
			yap.particles.push(...dust(this.random, bug.x, bug.y, 4));
		for (const spring of this.springs)
			yap.particles.push(...dust(this.random, spring.x, spring.y, 6));
		for (const gem of this.gems)
			yap.particles.push(...dust(this.random, gem.x, gem.y + 2, 3));
		this.bugs = [];
		this.springs = [];
		this.gems = [];
		this.score = 0;
		this.played = 0;
		this.combo = 0;
		this.comboLeft = 0;
		this.bugIn = FIRST_BUG;
		this.gemIn = FIRST_GEM;
	}

	// A bug now and then, more often as the run goes on, and a trampoline
	// less often.
	private turnUp(dt: number, yap: Yap) {
		this.bugIn -= dt;
		if (this.bugIn <= 0) {
			const now = challenge(this.played);
			this.bugIn = between(this.random, ...BUG_GAP) * now.gap;
			const kind = this.pick(now.odds);
			const spot = this.spot(yap, 10, ROOM[kind]);
			const live = this.bugs.filter((bug) => bug.dead === undefined);
			if (spot !== undefined && live.length < now.most) {
				const [ledge, x] = spot;
				this.bugs.push(hatch(kind, ledge, x, this.random));
				yap.particles.push(...dust(this.random, x, ledge.y, 4));
				yap.cue(POP);
			}
		}
		this.gemIn -= dt;
		if (this.gemIn <= 0) {
			this.gemIn = between(this.random, ...GEM_GAP);
			const spot = this.spot(yap, 6, ROOM.gem);
			if (spot !== undefined && this.gems.length < MOST_GEMS)
				this.gems.push(placeGem(...spot, this.random));
		}
		this.springIn -= dt;
		if (this.springIn > 0) return;
		this.springIn = between(this.random, ...SPRING_GAP);
		if (this.springs.some(ready)) return;
		const spot = this.spot(yap, SPRING_HALF + 2, ROOM.spring);
		if (spot !== undefined) this.springs.push(dropSpring(...spot));
	}

	// A kind of bug, as likely as its odds.
	private pick(odds: Readonly<Record<BugKind, number>>): BugKind {
		const total = BUG_KINDS.reduce((sum, kind) => sum + odds[kind], 0);
		let roll = this.random() * total;
		return (
			BUG_KINDS.find((kind) => {
				roll -= odds[kind];
				return roll < 0;
			}) ?? "beetle"
		);
	}

	// Scores a bug: more for each one in a row before Yap lands.
	private award(yap: Yap, x: number, y: number, worth: number) {
		const was = multiplier(this.combo);
		this.combo += 1;
		this.comboLeft = COMBO_TIME;
		const times = multiplier(this.combo);
		const points = worth * times;
		this.score += points;
		this.popups.push({
			x,
			y,
			text: times > 1 ? `+${points} X${times}` : `+${points}`,
			age: 0,
			big: times > 1,
		});
		yap.feel("happy", 1);
		if (times === was) return;
		// The multiplier goes up: a shout and confetti over Yap.
		const [cx, cy] = yap.crown();
		yap.mess.shout(`X${times}!`, cx, cy - 12);
		this.fling(cx, cy, CONFETTI_BURST);
		yap.cue(COMBO);
	}

	// The combo runs out; a long one is cheered.
	private endCombo(yap: Yap) {
		if (this.combo >= BIG_COMBO) {
			const [cx, cy] = yap.crown();
			yap.mess.shout(`${this.combo} COMBO!`, cx, cy - 12);
			this.fling(cx, cy, { ...CONFETTI_BURST, count: 40 });
		}
		this.combo = 0;
	}

	private fling(x: number, y: number, how: Burst) {
		this.bits.push(...burst(this.random, x, y, how));
	}

	// A place `room` or more below the window's top, on a ledge in reach and
	// away from Yap, a longer ledge more likely.
	private spot(
		yap: Yap,
		inset: number,
		room: number,
	): [Ledge, number] | undefined {
		const wide = this.ledges.filter(
			(ledge) => ledge.y >= room && ledge.x2 - ledge.x1 > 2 * inset,
		);
		const total = wide.reduce((sum, ledge) => sum + ledge.x2 - ledge.x1, 0);
		const m = yap.mover;
		for (let tries = 0; tries < 8; tries++) {
			let roll = this.random() * total;
			const ledge = wide.find((each) => {
				roll -= each.x2 - each.x1;
				return roll < 0;
			});
			if (ledge === undefined) return undefined;
			const x = between(this.random, ledge.x1 + inset, ledge.x2 - inset);
			if (Math.hypot(x - m.x, ledge.y - m.y) >= AWAY) return [ledge, x];
		}
		return undefined;
	}

	private meetBugs(
		dt: number,
		yap: Yap,
		before: Before,
		events: readonly MoveEvent[],
	) {
		const m = yap.mover;
		const { pace } = challenge(this.played);
		this.bugs = this.bugs.filter((bug) =>
			moveBug(bug, this.base, [m.x, m.y], this.random, dt, pace),
		);
		if (yap.state !== "normal") return;
		const strikes = yap.strikes();
		const slammed = events.some((event) => event.kind === "slamLand");
		const born: Bug[] = [];
		for (const bug of this.bugs) {
			if (bug.kind === "leak" && alive(bug)) this.drip(bug, dt);
			if (!hittable(bug)) continue;
			const { half, tall } = sizeOf(bug);
			const middle: Point = [bug.x, bug.y - tall / 2];
			const stomped = stomps(yap, before, bug);
			if (
				strikes.some((strike) => reach(strike, middle) < strike.r + half) ||
				(slammed &&
					bug.grounded &&
					bug.y === m.y &&
					Math.abs(bug.x - m.x) < SHOCK)
			) {
				born.push(...this.strike(yap, bug, "struck"));
			} else if (stomped && !spiky(bug)) {
				born.push(...this.strike(yap, bug, "squashed"));
			} else if (
				bites(bug) &&
				(stomped ||
					(Math.abs(m.x - bug.x) < HALF_WIDTH + half - 1 &&
						bug.y > m.y - BODY &&
						bug.y - tall < m.y)) &&
				yap.bitten(bug.x)
			) {
				backOff(bug, m.x);
			}
		}
		this.bugs.push(...born);
	}

	// A hit: squashed, which bounces Yap off unless it was slamming, or
	// struck. A memory leak that lives through it shrinks; a merge conflict
	// splits into what it returns.
	private strike(yap: Yap, bug: Bug, how: "squashed" | "struck"): Bug[] {
		const { tall } = sizeOf(bug);
		const middle = bug.y - tall / 2;
		const result = hit(bug, how, yap.mover.x);
		const squashed = how === "squashed";
		yap.impact(bug.x, middle, squashed ? STOMP_STOP : HITSTOP);
		if (squashed) {
			yap.particles.push(...dust(this.random, bug.x, bug.y, 6));
			if (yap.mover.slam !== "fall") yap.bounceOff(STOMP);
		}
		yap.cue(squashed ? SQUISH : WHACK);
		const colours = shellOf(bug.kind);
		if (result === "hurt") {
			this.fling(bug.x, middle, { ...SHELL_BURST, colours, count: 6 });
			return [];
		}
		this.fling(bug.x, middle, { ...SHELL_BURST, colours });
		this.award(yap, bug.x, bug.y - tall - 2, worthOf(bug));
		if (result === "split") {
			yap.cue(CRACK);
			return halves(bug);
		}
		if (squashed && this.random() < 0.3) yap.say(LINES.squashed);
		return [];
	}

	// A memory leak leaves drops of goo now and then, more as it grows.
	private drip(bug: Bug, dt: number) {
		if (this.random() > dt * (1 + 3 * bug.grown)) return;
		const { half } = sizeOf(bug);
		const x = bug.x + between(this.random, -half, half);
		this.fling(x, bug.y - 1, { ...DRIP_BURST, colours: shellOf(bug.kind) });
	}

	// Gems age and go; one Yap touches scores, with a sparkle.
	private meetGems(dt: number, yap: Yap) {
		for (const gem of this.gems) gem.age += dt;
		const playing = yap.state === "normal" && yap.fainted <= 0;
		this.gems = this.gems.filter((gem) => {
			if (gem.age >= GEM_TIME) return false;
			if (!playing || !touches(gem, yap.mover)) return true;
			this.fling(gem.x, gem.y, SPARKLE_BURST);
			this.award(yap, gem.x, gem.y - 6, GEM_WORTH);
			yap.cue(GEM);
			return false;
		});
	}

	private meetSprings(dt: number, yap: Yap, before: Before) {
		this.springs = this.springs.filter((each) =>
			moveSpring(each, this.base, dt),
		);
		if (yap.state !== "normal") return;
		for (const each of this.springs) {
			if (!ready(each)) continue;
			const top = each.y - SPRING_TALL;
			if (!cameDown(yap, before, each.x, top, SPRING_HALF)) continue;
			spring(each);
			yap.bounceOff(SPRING_SPEED);
			this.fling(each.x, top, BOING_BURST);
			yap.cue(BOING);
			yap.feel("happy", 1.5);
			if (this.random() < 0.5) yap.say(LINES.sprung);
		}
	}
}
