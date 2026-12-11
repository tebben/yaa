import { describe, expect, it } from "vitest";
import { FORMS, pop, settle, skin } from "../engine.ts";

type Point = readonly [number, number];

const crosses = (a: Point, b: Point, c: Point, d: Point) => {
	const side = (p: Point, q: Point, r: Point) =>
		Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
	return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
};

const selfCrossing = (points: readonly Point[]) => {
	const n = points.length;
	const at = (i: number): Point => points[i % n] ?? [0, 0];
	for (let i = 0; i < n; i++) {
		for (let j = i + 2; j < n; j++) {
			if (i === 0 && j === n - 1) continue;
			if (crosses(at(i), at(i + 1), at(j), at(j + 1))) return true;
		}
	}
	return false;
};

describe("the goo", () => {
	it("never crosses itself, however hard it is thrown about", () => {
		for (const form of Object.values(FORMS)) {
			const s = skin(form.outline);
			for (let frame = 0; frame < 120; frame++) {
				if (frame % 15 === 0) pop(s, form.outline, [3, -2], 120, 1);
				settle(s, form.outline, 1, 1 / 60);
				const body = form.outline.map(([x, y], i): Point => {
					const [ox = 0, oy = 0] = s.offsets[i] ?? [];
					return [x + ox, y + oy];
				});
				expect(selfCrossing(body)).toBe(false);
			}
		}
	});

	it("comes to rest on exactly its outline", () => {
		const s = skin(FORMS.drop.outline);
		pop(s, FORMS.drop.outline, [0, -8], 40, -1);
		for (let frame = 0; frame < 180; frame++) {
			settle(s, FORMS.drop.outline, -1, 1 / 60);
		}
		expect(s.offsets.flat().every((value) => value === 0)).toBe(true);
	});
});
