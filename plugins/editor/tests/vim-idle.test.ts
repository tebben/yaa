import { describe, expect, it } from "vitest";
import { isVimIdle } from "../vim-idle.ts";

const idle = {
	keyBuffer: [],
	operator: null,
	prefixRepeat: [],
	motionRepeat: [],
	registerName: null,
};
// An adapter, of which only the state it reads matters.
const state = (inputState: object, insertMode = false) => ({
	state: { vim: { insertMode, inputState: { ...idle, ...inputState } } },
});

describe("isVimIdle", () => {
	it("holds in normal mode with nothing typed", () => {
		expect(isVimIdle(state({}))).toBe(true);
		expect(isVimIdle(state({ keyBuffer: "" }))).toBe(true);
	});

	it("does not hold in insert mode or with a command half typed", () => {
		expect(isVimIdle(state({}, true))).toBe(false);
		expect(isVimIdle(state({ keyBuffer: "f" }))).toBe(false);
		expect(isVimIdle(state({ operator: "delete" }))).toBe(false);
		expect(isVimIdle(state({ prefixRepeat: ["2"] }))).toBe(false);
		expect(isVimIdle(state({ motionRepeat: ["3"] }))).toBe(false);
		expect(isVimIdle(state({ registerName: "a" }))).toBe(false);
	});

	it("does not hold for a state it cannot read", () => {
		expect(isVimIdle({})).toBe(false);
	});
});
