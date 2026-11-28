import { describe, expect, it } from "vitest";
import { endSpace, hiddenTabs, pageTabs, revealTab } from "../tab-window.ts";

// Five tabs of 100 in a strip that shows two and a half.
const widths = [100, 100, 100, 100, 100];
const room = 250;

describe("tab window", () => {
	it("stays while the tab is in sight", () => {
		expect(revealTab(widths, room, 1, 2)).toBe(1);
	});

	it("moves as little as shows the tab whole, from a whole tab", () => {
		expect(revealTab(widths, room, 0, 2)).toBe(1);
		expect(revealTab(widths, room, 3, 1)).toBe(1);
		expect(revealTab(widths, room, 0, 4)).toBe(3);
	});

	it("starts on a tab wider than the strip", () => {
		expect(revealTab([100, 400, 100], room, 0, 1)).toBe(1);
	});

	it("comes back when tabs go from the end", () => {
		expect(revealTab([100, 100], room, 3, undefined)).toBe(0);
		expect(revealTab(widths, room, 1, undefined)).toBe(1);
	});

	it("counts the tabs not wholly in sight", () => {
		expect(hiddenTabs(widths, room, 0)).toEqual({ before: 0, after: 3 });
		expect(hiddenTabs(widths, room, 3)).toEqual({ before: 3, after: 0 });
	});

	it("pages by the tabs in sight, within the ends", () => {
		expect(pageTabs(widths, room, 0, 1)).toBe(2);
		expect(pageTabs(widths, room, 2, 1)).toBe(3);
		expect(pageTabs(widths, room, 3, -1)).toBe(1);
		expect(pageTabs(widths, room, 1, -1)).toBe(0);
		expect(pageTabs([400, 400], room, 0, 1)).toBe(1);
	});

	it("leaves room after the end to start on a whole tab there", () => {
		expect(endSpace(widths, room)).toBe(50);
	});
});
