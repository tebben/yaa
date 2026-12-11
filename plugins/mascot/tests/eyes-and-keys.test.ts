import { describe, expect, it } from "vitest";
import { eyePlaces, keyDown, keyUp, pad, take } from "../engine.ts";

describe("Yap's eyes", () => {
	it("keep a pixel between them however close a form puts them", () => {
		const [left, right] = eyePlaces([
			[1, -8],
			[2, -8],
		]);
		expect((right?.[0] ?? 0) - (left?.[0] ?? 0)).toBeGreaterThanOrEqual(4);
	});

	it("stay where a form puts them far enough apart", () => {
		const eyes = [
			[0.6, -8.6],
			[4.6, -8.6],
		] as const;
		expect(eyePlaces(eyes)).toBe(eyes);
	});
});

describe("the keys that play Yap", () => {
	it("count a press once and a hold while it lasts", () => {
		const p = pad();
		keyDown(p, "KeyW");
		keyDown(p, "KeyD");
		expect(take(p)).toMatchObject({
			x: 1,
			y: -1,
			jumpPressed: true,
			jumpHeld: true,
		});
		keyDown(p, "KeyW");
		expect(take(p)).toMatchObject({ jumpPressed: false, jumpHeld: true });
		keyUp(p, "KeyW");
		keyDown(p, "ShiftLeft");
		expect(take(p)).toMatchObject({
			x: 1,
			y: 0,
			jumpHeld: false,
			dashPressed: true,
		});
	});

	it("cancels out opposite directions", () => {
		const p = pad();
		keyDown(p, "ArrowLeft");
		keyDown(p, "KeyD");
		expect(take(p).x).toBe(0);
	});

	it("press the special move with E or L, once", () => {
		const p = pad();
		keyDown(p, "KeyE");
		expect(take(p).specialPressed).toBe(true);
		expect(take(p).specialPressed).toBe(false);
		keyUp(p, "KeyE");
		keyDown(p, "KeyL");
		expect(take(p).specialPressed).toBe(true);
	});
});
