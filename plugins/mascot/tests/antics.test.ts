import { describe, expect, it } from "vitest";
import {
	ACTIVITIES,
	ANTICS,
	type AnticKind,
	CRUSHED_CAN,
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

// Something on the page that counts how it is moved and put back.
const prop = (x1: number, y1: number, x2: number, y2: number) => {
	const counts = { moved: false, putBack: 0 };
	const grip: Grip = {
		x1,
		y1,
		x2,
		y2,
		move() {
			counts.moved = true;
		},
		putBack() {
			counts.putBack++;
			counts.moved = false;
		},
	};
	return { counts, grip };
};

const icon = (x: number, y: number) => prop(x, y, x + 4, y + 4);

// A page of icons and labels about the window: high up, on and under the
// panel, and near the floor.
const page = () => [
	icon(200, 30),
	icon(120, 60),
	icon(300, 84),
	icon(90, 140),
	icon(330, 196),
	prop(150, 100, 200, 106),
	prop(250, 160, 290, 166),
	prop(60, 40, 120, 47),
];

describe("asshole mode", () => {
	it.each(ANTICS)(
		"%s plays out, leaving Yap itself and the page put back",
		(kind) => {
			for (const [seed, props] of [
				[3, page()],
				[5, page()],
				[8, page()],
				[13, []],
			] as const) {
				const yap = new Yap(world, seeded(seed), 200);
				// No antic but the one asked for.
				yap.activity = { ...MISCHIEF_ONLY, mischief: 0.001 };
				yap.setMischief({ grips: () => props.map((p) => p.grip) });
				yap.point([260, 90]);
				for (let step = 0; step < 30; step++) yap.update(STEP, NO_INPUT);
				const started = yap.misbehave(kind);
				// Without anything on the page an antic may not go, but every
				// one goes with a page to work with.
				if (props.length > 0) expect(started).toBe(true);
				if (!started) continue;
				let t = 0;
				while (yap.misbehaving() === kind) {
					yap.update(STEP, NO_INPUT);
					yap.takeCues();
					yap.picture();
					t += STEP;
					expect(t).toBeLessThan(15);
				}
				expect(yap.guise).toBeUndefined();
				expect(yap.lean).toBe(0);
				expect(yap.engine).toBeUndefined();
				expect(yap.mover.x).toBeGreaterThanOrEqual(HALF_WIDTH);
				expect(yap.mover.x).toBeLessThanOrEqual(world.width - HALF_WIDTH);
				for (const p of props) expect(p.counts.moved).toBe(false);
				// What it left about clears in time.
				for (let step = 0; step < 60 * (LITTER_TIME + 2); step++)
					yap.mess.update(STEP, world, seeded(1));
				expect(yap.mess.empty()).toBe(true);
			}
		},
	);

	it("gets up to antics on its own, one after another", () => {
		const props = page();
		const yap = new Yap(world, seeded(3), 200);
		yap.activity = MISCHIEF_ONLY;
		yap.setMischief({ grips: () => props.map((p) => p.grip) });
		const seen = new Set<AnticKind>();
		for (let step = 0; step < 60 * 60 * 3; step++) {
			yap.update(STEP, NO_INPUT);
			yap.takeCues();
			const now = yap.misbehaving();
			if (now !== undefined) seen.add(now);
		}
		expect(seen.size).toBeGreaterThan(8);
	});

	it("walks clear of the window's sides before turning into the street organ", () => {
		const narrow: World = { width: 70, floor: 220, platforms: [] };
		for (let k = 0; k < 5; k++) {
			const yap = new Yap(narrow, seeded(7 + k), 5);
			yap.activity = { ...MISCHIEF_ONLY, mischief: 0.001 };
			yap.setMischief({ grips: () => [] });
			yap.update(STEP, NO_INPUT);
			expect(yap.misbehave("organ")).toBe(true);
			let played = false;
			while (yap.misbehaving() === "organ") {
				yap.update(STEP, NO_INPUT);
				yap.takeCues();
				if (yap.guise?.label === "Street organ") {
					played = true;
					expect(yap.mover.x).toBeGreaterThanOrEqual(15);
					expect(yap.mover.x).toBeLessThanOrEqual(narrow.width - 15);
				}
			}
			expect(played).toBe(true);
		}
	});

	it("lets go of what it hangs from inside the window, even at its side", () => {
		const corner = icon(world.width - 5, 30);
		for (let k = 0; k < 6; k++) {
			const yap = new Yap(world, seeded(13 + k), world.width - 30);
			yap.activity = { ...MISCHIEF_ONLY, mischief: 0.001 };
			yap.setMischief({ grips: () => [corner.grip] });
			yap.update(STEP, NO_INPUT);
			expect(yap.misbehave("grab")).toBe(true);
			while (yap.misbehaving() === "grab") {
				yap.update(STEP, NO_INPUT);
				yap.takeCues();
			}
			expect(yap.mover.x).toBeGreaterThanOrEqual(HALF_WIDTH);
			expect(yap.mover.x).toBeLessThanOrEqual(world.width - HALF_WIDTH);
		}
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
		const corner = icon(200, 30);
		const yap = new Yap(world, seeded(11), 200);
		yap.activity = { ...MISCHIEF_ONLY, mischief: 0.001 };
		yap.setMischief({ grips: () => [corner.grip] });
		yap.update(STEP, NO_INPUT);
		expect(yap.misbehave("grab")).toBe(true);
		for (let step = 0; step < 60 * 10 && !corner.counts.moved; step++)
			yap.update(STEP, NO_INPUT);
		expect(corner.counts.moved).toBe(true);
		yap.setMischief(undefined);
		expect(yap.misbehaving()).toBeUndefined();
		expect(corner.counts.moved).toBe(false);
		expect(yap.lean).toBe(0);
	});

	it("never picks an antic already tried, nor one at all once all were", () => {
		const random = seeded(5);
		for (const last of ANTICS) {
			for (let k = 0; k < 50; k++)
				expect(pickAntic(random, new Set([last]))).not.toBe(last);
		}
		expect(pickAntic(random, new Set(ANTICS))).toBeUndefined();
	});

	it("only grabs what it can hang from above the floor", () => {
		const m = mover(200, world.floor);
		const low = icon(100, world.floor - 6).grip;
		const wide = { ...icon(100, 40).grip, x2: 300 };
		const fine = icon(300, 40).grip;
		for (let k = 0; k < 20; k++)
			expect(pickGrip([low, wide, fine], m, world, seeded(k))).toBe(fine);
		expect(pickGrip([low, wide], m, world, seeded(1))).toBeUndefined();
	});
});

describe("the mess", () => {
	it("lets litter land, lie, and go", () => {
		const mess = new Mess();
		const random = seeded(2);
		mess.toss(CRUSHED_CAN, [100, 60], 80, -150, 9);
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
		mess.atScreen(CRUSHED_CAN, [100, 200], [200, 80]);
		const events = [];
		for (let t = 0; t < 1; t += STEP)
			events.push(...mess.update(STEP, world, random));
		expect(events).toEqual([{ kind: "hit", x: 200, y: 80, crack: true }]);
		expect(mess.cracks.length).toBe(1);
		for (let t = 0; t < 6; t += STEP) mess.update(STEP, world, random);
		expect(mess.empty()).toBe(true);
	});

	it("keeps what sticks to the glass there a while, uncracked", () => {
		const mess = new Mess();
		const random = seeded(4);
		mess.atScreen(CRUSHED_CAN, [100, 200], [200, 80], {
			crack: false,
			stick: 2,
			slide: 0.2,
		});
		for (let t = 0; t < 2; t += STEP) mess.update(STEP, world, random);
		expect(mess.cracks).toEqual([]);
		expect(mess.trash[0]?.y).toBe(80);
		for (let t = 0; t < 20; t += STEP) mess.update(STEP, world, random);
		expect(mess.empty()).toBe(true);
	});
});
