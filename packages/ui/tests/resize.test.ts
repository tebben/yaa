import { describe, expect, it } from "vitest";
import { clampSize, resizeKey } from "../index.ts";

const range = { min: 180, max: 480, step: 8 };

describe("resizing", () => {
	it("clamps dragging at both limits without snapping intermediate sizes", () => {
		expect(clampSize(100, range)).toBe(180);
		expect(clampSize(600, range)).toBe(480);
		expect(clampSize(253.5, range)).toBe(253.5);
	});

	it("steps in either direction from the current size and stops at the limits", () => {
		expect(resizeKey("ArrowLeft", 253, 248, range)).toBe(245);
		expect(resizeKey("ArrowRight", 253, 248, range)).toBe(261);
		expect(resizeKey("ArrowLeft", 182, 248, range)).toBe(180);
		expect(resizeKey("ArrowRight", 478, 248, range)).toBe(480);
	});

	it("reaches the limits and default by keyboard and leaves other keys alone", () => {
		expect(resizeKey("Home", 300, 248, range)).toBe(180);
		expect(resizeKey("End", 300, 248, range)).toBe(480);
		expect(resizeKey("Enter", 300, 248, range)).toBe(248);
		expect(resizeKey("Tab", 300, 248, range)).toBeUndefined();
	});
});
