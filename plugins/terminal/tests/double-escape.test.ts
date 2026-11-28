import { describe, expect, it } from "vitest";
import { createDoubleEscape } from "../double-escape.ts";

const press = (timeStamp: number, key = "Escape", more = {}) => ({
	key,
	repeat: false,
	ctrlKey: false,
	shiftKey: false,
	altKey: false,
	metaKey: false,
	timeStamp,
	...more,
});

describe("createDoubleEscape", () => {
	it("takes the second of two quick Escapes", () => {
		const leaves = createDoubleEscape();
		expect(leaves(press(0))).toBe(false);
		expect(leaves(press(400))).toBe(true);
		expect(leaves(press(500))).toBe(false);
	});

	it("starts over after a slow one or another key", () => {
		const leaves = createDoubleEscape();
		leaves(press(0));
		expect(leaves(press(401))).toBe(false);
		leaves(press(450, "a"));
		expect(leaves(press(500))).toBe(false);
		leaves(press(550, "Escape", { shiftKey: true }));
		expect(leaves(press(600))).toBe(false);
	});

	it("does not count a held key's repeats", () => {
		const leaves = createDoubleEscape();
		leaves(press(0));
		expect(leaves(press(30, "Escape", { repeat: true }))).toBe(false);
		expect(leaves(press(200))).toBe(true);
	});
});
