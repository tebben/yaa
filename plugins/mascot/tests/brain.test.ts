import { describe, expect, it } from "vitest";
import {
	ACTIVITIES,
	type MoveEvent,
	mover,
	type Plan,
	resting,
	step,
	think,
	type World,
} from "../engine.ts";

const world: World = { width: 300, floor: 200, platforms: [] };

// A fixed sequence, so every run decides the same.
const seeded = (seed: number) => {
	let state = seed;
	return () => {
		state = (state * 1664525 + 1013904223) % 2 ** 32;
		return state / 2 ** 32;
	};
};

// How many of `count` fresh plans are of each kind.
const plans = (activity: keyof typeof ACTIVITIES, count: number) => {
	const random = seeded(7);
	const m = mover(150, world.floor);
	const kinds: Record<string, number> = {};
	for (let i = 0; i < count; i++) {
		const done: Plan = resting(0);
		const { plan } = think(done, m, world, random, ACTIVITIES[activity], 0, 0);
		kinds[plan.kind] = (kinds[plan.kind] ?? 0) + 1;
	}
	return kinds;
};

describe("activity", () => {
	it("makes a busier Yap rest less and zoom more", () => {
		const couch = plans("couch", 2000);
		const gremlin = plans("gremlin", 2000);
		expect(couch["idle"] ?? 0).toBeGreaterThan(1300);
		expect(gremlin["idle"] ?? 0).toBeLessThan(300);
		expect(gremlin["zoom"] ?? 0).toBeGreaterThan(couch["zoom"] ?? 0);
	});

	it("still gives a couch potato the odd zoomies", () => {
		const zooms = plans("couch", 2000)["zoom"] ?? 0;
		expect(zooms).toBeGreaterThan(20);
		expect(zooms).toBeLessThan(120);
	});
});

// Runs Yap's own plan from `plan` for `seconds`; every move event.
const follow = (plan: Plan, w: World, x: number, seconds: number) => {
	const random = seeded(3);
	const m = mover(x, w.floor);
	const events: MoveEvent[] = [];
	let current = plan;
	for (let t = 0; t < seconds; t += 1 / 60) {
		const thought = think(current, m, w, random, ACTIVITIES.couch, t, 1 / 60);
		current = thought.plan;
		events.push(...step(m, thought.input, w, 1 / 60, thought.pace));
	}
	return { m, events, plan: current };
};

describe("zoomies", () => {
	it("turn short of the window's sides, unless reckless", () => {
		const zoom = (reckless: boolean): Plan => ({
			kind: "zoom",
			left: 20,
			direction: 1,
			reckless,
		});
		const safe = follow(zoom(false), world, 150, 10);
		expect(safe.events.filter((e) => e.kind === "wall")).toEqual([]);
		const wild = follow(zoom(true), world, 150, 10);
		expect(wild.events.some((e) => e.kind === "wall")).toBe(true);
	});
});

describe("reading", () => {
	const withChat: World = {
		...world,
		chat: { x1: 200, y1: 10, x2: 300, y2: 200 },
	};

	it("spends some rests reading the chat, when there is one", () => {
		const random = seeded(9);
		const m = mover(150, world.floor);
		let reads = 0;
		for (let i = 0; i < 1000; i++) {
			const { plan } = think(
				resting(0),
				m,
				withChat,
				random,
				ACTIVITIES.couch,
				0,
				0,
			);
			if (plan.kind === "read") reads++;
		}
		expect(reads).toBeGreaterThan(100);
		const { plan } = think(
			resting(0),
			m,
			world,
			seeded(9),
			ACTIVITIES.couch,
			0,
			0,
		);
		expect(plan.kind).not.toBe("read");
	});

	it("walks up beside the chat and reads it, facing it", () => {
		const plan: Plan = {
			kind: "read",
			left: 5,
			goal: 194,
			face: 1,
			since: undefined,
		};
		const { m, plan: after } = follow(plan, withChat, 60, 3);
		expect(Math.abs(m.x - 194)).toBeLessThanOrEqual(2);
		expect(m.facing).toBe(1);
		expect(after.kind === "read" && after.since !== undefined).toBe(true);
	});
});
