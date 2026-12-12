import { describe, expect, it } from "vitest";
import { decorate, growth, hop } from "../engine.ts";

const FORM_IDS = ["drop", "dino", "viking"] as const;

const pixels = (
	form: (typeof FORM_IDS)[number],
	shown: (x: number) => number,
	t = 1,
) => {
	const put: string[] = [];
	decorate(form, {
		put: (x, y, colour) => put.push(`${x},${y},${colour}`),
		x1: 10,
		x2: 200,
		y: 50,
		seed: 42,
		t,
		shown,
		tone: "tone",
	});
	return put;
};

describe("panel decorations", () => {
	it("grow out from where Yap changed form", () => {
		const shown = growth(100, 0.2);
		expect(shown(100)).toBe(1);
		expect(shown(90)).toBe(1);
		expect(shown(125)).toBeGreaterThan(0);
		expect(shown(125)).toBeLessThan(1);
		expect(shown(200)).toBe(0);
		expect(growth(100, 0)(100)).toBe(0);
	});

	it("draw nothing where they have not grown", () => {
		for (const form of FORM_IDS) expect(pixels(form, () => 0)).toEqual([]);
	});

	it("stay where they are while they grow", () => {
		for (const form of FORM_IDS) {
			const full = new Set(pixels(form, () => 1));
			const left = pixels(form, (x) => (x < 100 ? 1 : 0));
			expect(left.length).toBeGreaterThan(0);
			for (const pixel of left) expect(full).toContain(pixel);
		}
	});

	it("hop near a slam, and only on its surface", () => {
		const slam = [{ x: 50, y: 20, age: 0.1 }];
		expect(hop(slam, 50, 20)).toBeGreaterThan(0);
		expect(hop(slam, 50, 40)).toBe(0);
		expect(hop(slam, 150, 20)).toBe(0);
		expect(hop([{ x: 50, y: 20, age: 2 }], 50, 20)).toBe(0);
	});
});
