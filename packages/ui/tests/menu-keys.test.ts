import { describe, expect, it } from "vitest";
import { menuArrow, menuDirection } from "../menu-keys.ts";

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

describe("menuDirection", () => {
	it("moves with H, J, K and L, and with Ctrl N and Ctrl P", () => {
		expect(menuDirection(press("h"))).toBe("ArrowLeft");
		expect(menuDirection(press("l"))).toBe("ArrowRight");
		expect(menuDirection(press("j"))).toBe("ArrowDown");
		expect(menuDirection(press("k"))).toBe("ArrowUp");
		expect(menuDirection(press("n", true))).toBe("ArrowDown");
		expect(menuDirection(press("p", true))).toBe("ArrowUp");
	});

	it("ignores modified H and L and other keys", () => {
		expect(menuDirection(press("h", true))).toBeUndefined();
		expect(menuDirection(press("l", true))).toBeUndefined();
		expect(menuDirection({ ...press("h"), altKey: true })).toBeUndefined();
		expect(menuDirection(press("H"))).toBeUndefined();
		expect(menuDirection(press("b"))).toBeUndefined();
	});
});
