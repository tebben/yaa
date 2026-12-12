import { describe, expect, it } from "vitest";
import {
	ACTIVITIES,
	ANTICS,
	type AnticKind,
	type Grip,
	HALF_WIDTH,
	LITTER_TIME,
	Mess,
	mover,
	NO_INPUT,
	pickAntic,
	pickGrip,
	type World,
	Yap,
} from "../engine.ts";

const STEP = 1 / 60;
const world: World = {
	width: 400,
	floor: 220,
	platforms: [{ x1: 40, x2: 360, y: 120 }],
};

// A fixed sequence, so every run decides the same.
const seeded = (seed: number) => {
	let state = seed;
	return () => {
		state = (state * 1664525 + 1013904223) % 2 ** 32;
		return state / 2 ** 32;
	};
};

// A Yap that stands about and does nothing but antics, one after another.
const MISCHIEF_ONLY = {
	...ACTIVITIES.couch,
	rest: 1,
	fidget: 0,
	sleepAfter: Number.POSITIVE_INFINITY,
	mischief: 120,
};

// An icon on the page that counts how it is moved and put back.
const icon = (x: number, y: number) => {
	const grip = {
		x1: x,
		y1: y,
		x2: x + 4,
		y2: y + 4,
		moved: false,
		putBack: 0,
		move() {
			grip.moved = true;
		},
		back() {
			grip.putBack++;
			grip.moved = false;
		},
	};
	const asGrip: Grip = {
		x1: grip.x1,
		y1: grip.y1,
		x2: grip.x2,
		y2: grip.y2,
		move: grip.move,
		putBack: grip.back,
	};
	return { grip, asGrip };
};

describe("asshole mode", () => {
	it("gets up to every antic, each ending with Yap itself and the page put back", () => {
		const page = icon(200, 30);
		const yap = new Yap(world, seeded(3), 200);
		yap.activity = MISCHIEF_ONLY;
		yap.setMischief({ grips: () => [page.asGrip] });
		const seen = new Set<AnticKind>();
		let running: AnticKind | undefined;
		let since = 0;
		for (
			let step = 0;
			step < 60 * 60 * 5 && seen.size < ANTICS.length;
			step++
		) {
			yap.update(STEP, NO_INPUT);
			yap.takeCues();
			const now = yap.misbehaving();
			if (now !== undefined) {
				seen.add(now);
				since = now === running ? since + STEP : 0;
				expect(since).toBeLessThan(15);
			} else if (running !== undefined) {
				expect(yap.guise).toBeUndefined();
				expect(yap.lean).toBe(0);
				expect(yap.engine).toBeUndefined();
				expect(page.grip.moved).toBe(false);
			}
			running = now;
		}
		expect([...seen].sort()).toEqual([...ANTICS].sort());
		expect(page.grip.putBack).toBeGreaterThan(0);
	});

	it("walks clear of the window's sides before turning into the street organ", () => {
		const narrow: World = { width: 70, floor: 220, platforms: [] };
		const yap = new Yap(narrow, seeded(7), 5);
		yap.activity = MISCHIEF_ONLY;
		yap.setMischief({ grips: () => [] });
		let organs = 0;
		let playing = false;
		for (let step = 0; step < 60 * 60 * 20 && organs < 5; step++) {
			yap.update(STEP, NO_INPUT);
			yap.takeCues();
			const now = yap.guise?.label === "Street organ";
			if (now) {
				expect(yap.mover.x).toBeGreaterThanOrEqual(15);
				expect(yap.mover.x).toBeLessThanOrEqual(narrow.width - 15);
			}
			if (now && !playing) organs++;
			playing = now;
		}
		expect(organs).toBe(5);
	});

	it("lets go of what it hangs from inside the window, even at its side", () => {
		const corner = icon(world.width - 5, 30);
		const yap = new Yap(world, seeded(13), world.width - 30);
		yap.activity = MISCHIEF_ONLY;
		yap.setMischief({ grips: () => [corner.asGrip] });
		let grabs = 0;
		let was: AnticKind | undefined;
		for (let step = 0; step < 60 * 60 * 30 && grabs < 6; step++) {
			yap.update(STEP, NO_INPUT);
			yap.takeCues();
			const now = yap.misbehaving();
			if (was === "grab" && now !== "grab") grabs++;
			if (now !== "grab") {
				expect(yap.mover.x).toBeGreaterThanOrEqual(HALF_WIDTH);
				expect(yap.mover.x).toBeLessThanOrEqual(world.width - HALF_WIDTH);
			}
			was = now;
		}
		expect(grabs).toBe(6);
	});

	it("starts an antic only standing still, and wakes from a nap for one", () => {
		const yap = new Yap(world, seeded(17), 200);
		yap.activity = { ...ACTIVITIES.gremlin, mischief: 30 };
		yap.setMischief({ grips: () => [] });
		let started = 0;
		let wasStill = false;
		let was: AnticKind | undefined;
		for (let step = 0; step < 60 * 60 * 5; step++) {
			yap.update(STEP, NO_INPUT);
			yap.takeCues();
			const now = yap.misbehaving();
			if (now !== undefined && was === undefined) {
				expect(wasStill).toBe(true);
				started++;
			}
			wasStill = yap.mover.grounded && yap.mover.vx === 0;
			was = now;
		}
		expect(started).toBeGreaterThan(20);

		const napper = new Yap(world, seeded(19), 200);
		napper.activity = { ...ACTIVITIES.couch, sleepAfter: 1, mischief: 2 };
		napper.setMischief({ grips: () => [] });
		let woken = 0;
		let asleep = false;
		for (let step = 0; step < 60 * 60 * 5; step++) {
			napper.update(STEP, NO_INPUT);
			napper.takeCues();
			if (asleep && napper.misbehaving() !== undefined) woken++;
			asleep = napper.asleep();
		}
		expect(woken).toBeGreaterThan(0);
	});

	it("stops an antic under way when turned off, putting back what it holds", () => {
		const page = icon(200, 30);
		const yap = new Yap(world, seeded(11), 200);
		yap.activity = MISCHIEF_ONLY;
		yap.setMischief({ grips: () => [page.asGrip] });
		for (let step = 0; step < 60 * 60 * 10 && !page.grip.moved; step++)
			yap.update(STEP, NO_INPUT);
		expect(page.grip.moved).toBe(true);
		yap.setMischief(undefined);
		expect(yap.misbehaving()).toBeUndefined();
		expect(page.grip.moved).toBe(false);
		expect(yap.lean).toBe(0);
	});

	it("never does the same antic twice in a row, nor grabs with nothing to grab", () => {
		const random = seeded(5);
		for (const last of ANTICS) {
			for (let k = 0; k < 200; k++) {
				const next = pickAntic(random, last, false);
				expect(next).not.toBe(last);
				expect(next).not.toBe("grab");
			}
		}
	});

	it("only grabs what it can hang from above the floor", () => {
		const m = mover(200, world.floor);
		const low = icon(100, world.floor - 6).asGrip;
		const wide = { ...icon(100, 40).asGrip, x2: 300 };
		const fine = icon(300, 40).asGrip;
		for (let k = 0; k < 20; k++)
			expect(pickGrip([low, wide, fine], m, world, seeded(k))).toBe(fine);
		expect(pickGrip([low, wide], m, world, seeded(1))).toBeUndefined();
	});
});

describe("the mess", () => {
	it("lets litter land, lie, and go", () => {
		const mess = new Mess();
		const random = seeded(2);
		mess.toss("crushedCan", [100, 60], 80, -150, 9);
		for (let t = 0; t < 3; t += STEP) mess.update(STEP, world, random);
		const [can] = mess.trash;
		expect(can?.phase).toBe("lying");
		// On the panel it fell on, not through it.
		expect(can?.y).toBe(119);
		for (let t = 0; t < LITTER_TIME + 1; t += STEP)
			mess.update(STEP, world, random);
		expect(mess.trash).toEqual([]);
	});

	it("cracks the screen where a can hits it, which then slides away", () => {
		const mess = new Mess();
		const random = seeded(4);
		mess.atScreen("crushedCan", [100, 200], [200, 80]);
		const events = [];
		for (let t = 0; t < 1; t += STEP)
			events.push(...mess.update(STEP, world, random));
		expect(events).toEqual([{ kind: "hit", x: 200, y: 80 }]);
		expect(mess.cracks.length).toBe(1);
		for (let t = 0; t < 6; t += STEP) mess.update(STEP, world, random);
		expect(mess.empty()).toBe(true);
	});
});
