import { describe, expect, it } from "vitest";
import {
	ACTIVITIES,
	mover,
	type Plan,
	resting,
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
