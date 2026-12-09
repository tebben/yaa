import { describe, expect, it } from "vitest";
import { capturePlacement, reopening } from "../dock.ts";

const grid = { left: 0, top: 0, right: 1000, bottom: 800 };
const group = (
	kinds: string[],
	left: number,
	top: number,
	right: number,
	bottom: number,
) => ({ kinds, box: { left, top, right, bottom } });

// Files | Editor over Terminal | Chat
const files = group(["files"], 0, 0, 200, 800);
const editor = group(["editor"], 200, 0, 700, 500);
const terminal = group(["terminal"], 200, 500, 700, 800);
const chat = group(["chat"], 700, 0, 1000, 800);

describe("capturePlacement", () => {
	it("remembers the tab it had and the tabs it shared", () => {
		const tabs = group(["editor", "terminal", "git"], 200, 0, 700, 500);
		expect(capturePlacement("terminal", tabs, [chat], grid)).toEqual({
			tabbed: { with: ["editor", "git"], index: 1 },
			width: 500,
			height: 500,
		});
	});

	it("remembers the panel it sat beside, and on which side", () => {
		expect(
			capturePlacement("terminal", terminal, [files, editor, chat], grid),
		).toEqual({
			beside: { kinds: ["editor"], side: "below" },
			width: 500,
			height: 300,
		});
	});

	it("remembers the edge of the grid a group spanned", () => {
		expect(
			capturePlacement("chat", chat, [files, editor, terminal], grid),
		).toEqual({
			edge: "right",
			width: 300,
			height: 800,
		});
		const bottom = group(["terminal"], 0, 500, 1000, 800);
		const top = group(["editor"], 0, 0, 1000, 500);
		expect(capturePlacement("terminal", bottom, [top], grid)).toMatchObject({
			edge: "below",
			height: 300,
		});
	});

	it("remembers only its size when nothing is beside it", () => {
		const middle = group(["a"], 100, 100, 300, 300);
		expect(capturePlacement("a", middle, [], grid)).toEqual({
			width: 200,
			height: 200,
		});
	});
});

describe("reopening", () => {
	const size = { width: 500, height: 300 };

	it("goes back to the tab group while a sibling is open", () => {
		const placement = {
			tabbed: { with: ["editor", "git"], index: 1 },
			...size,
		};
		expect(reopening(placement, new Set(["git", "chat"]))).toEqual({
			how: "tab",
			with: "git",
			index: 1,
		});
	});

	it("splits the panel it sat beside, at the height it had", () => {
		const placement = {
			beside: { kinds: ["editor"], side: "below" as const },
			...size,
		};
		expect(reopening(placement, new Set(["editor"]))).toEqual({
			how: "beside",
			reference: "editor",
			side: "below",
			size: 300,
		});
	});

	it("takes the width of a split to the side", () => {
		const placement = {
			beside: { kinds: ["editor"], side: "right" as const },
			...size,
		};
		expect(reopening(placement, new Set(["editor"]))).toMatchObject({
			size: 500,
		});
	});

	it("falls back to the edge when the panels it went by are closed", () => {
		const placement = {
			beside: { kinds: ["editor"], side: "below" as const },
			tabbed: { with: ["git"], index: 0 },
			edge: "right" as const,
			...size,
		};
		expect(reopening(placement, new Set(["chat"]))).toEqual({
			how: "edge",
			side: "right",
			size: 500,
		});
	});

	it("leaves the default when nothing is left to go by", () => {
		const placement = {
			beside: { kinds: ["editor"], side: "below" as const },
			...size,
		};
		expect(reopening(placement, new Set())).toBeUndefined();
		expect(reopening(size, new Set(["editor"]))).toBeUndefined();
	});
});
