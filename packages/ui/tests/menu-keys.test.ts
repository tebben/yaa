import { describe, expect, it } from "vitest";
import { menuArrow } from "../menu-keys.ts";

const press = (key: string, ctrlKey = false) => ({
	key,
	ctrlKey,
	altKey: false,
	metaKey: false,
});

describe("menuArrow", () => {
	it("moves with J and K, and with Ctrl N and Ctrl P", () => {
		expect(menuArrow(press("j"))).toBe("ArrowDown");
		expect(menuArrow(press("k"))).toBe("ArrowUp");
		expect(menuArrow(press("n", true))).toBe("ArrowDown");
		expect(menuArrow(press("p", true))).toBe("ArrowUp");
	});

	it("leaves the keys that mean something else alone", () => {
		expect(menuArrow(press("n"))).toBeUndefined();
		expect(menuArrow(press("j", true))).toBeUndefined();
		expect(menuArrow(press("x"))).toBeUndefined();
		expect(menuArrow({ ...press("j"), altKey: true })).toBeUndefined();
	});
});
