import { describe, expect, it } from "vitest";
import {
	groupRows,
	jumpEdge,
	type NavNode,
	stepHalfPage,
	stepHorizontal,
	stepVertical,
} from "../focus.ts";

const node = (
	index: number,
	left: number,
	top: number,
	width = 100,
	height = 28,
	extra?: Pick<
		NavNode,
		| "rowGroup"
		| "columnGroup"
		| "primary"
		| "scrollGroup"
		| "zoneTop"
		| "localTop"
		| "localBottom"
	>,
): NavNode => ({
	index,
	rect: { left, top, right: left + width, bottom: top + height },
	...extra,
});

describe("spatial-nav", () => {
	it("groups overlapping items into visual rows sorted left to right", () => {
		const rows = groupRows([
			node(0, 220, 12, 60, 24),
			node(1, 20, 10, 180, 28, { primary: true }),
			node(2, 20, 50, 180, 28, { primary: true }),
			node(3, 220, 52, 60, 24),
		]);
		expect(rows.map((row) => row.items.map((item) => item.index))).toEqual([
			[1, 0],
			[2, 3],
		]);
		expect(rows[0]?.primaryIndex).toBe(0);
	});

	it("snaps vertical moves to primary item while h/l moves within a row", () => {
		const rows = groupRows([
			node(0, 10, 10, 30, 24),
			node(1, 50, 10, 150, 24, { primary: true }),
			node(2, 210, 10, 60, 24),
			node(3, 10, 50, 30, 24),
			node(4, 50, 50, 150, 24, { primary: true }),
			node(5, 210, 50, 60, 24),
		]);
		// From primary item 1, l moves right to 2 and h moves left to 0.
		expect(stepHorizontal(rows, 1, 1, false)).toBe(2);
		expect(stepHorizontal(rows, 1, -1, false)).toBe(0);
		expect(stepHorizontal(rows, 2, 1, false)).toBeUndefined();
		// From secondary item 2, j snaps back to next row's primary item 4.
		expect(stepVertical(rows, 2, 1, false)).toBe(4);
		expect(stepVertical(rows, 5, -1, false)).toBe(1);
	});

	it("supports row groups for multi-line cards and column groups for boards", () => {
		const rows = groupRows([
			// Top toolbar (ungrouped)
			node(0, 10, 10, 80, 28),
			node(1, 100, 10, 80, 28),
			// Column 0: card A (items 2,3,4) and card B (items 5,6)
			node(2, 10, 60, 24, 20, { columnGroup: 0, rowGroup: 1 }),
			node(3, 10, 84, 180, 32, { columnGroup: 0, rowGroup: 1, primary: true }),
			node(4, 130, 120, 60, 24, { columnGroup: 0, rowGroup: 1 }),
			node(5, 10, 160, 180, 32, { columnGroup: 0, rowGroup: 2, primary: true }),
			node(6, 130, 196, 60, 24, { columnGroup: 0, rowGroup: 2 }),
			// Column 1: card C (items 7,8)
			node(7, 250, 155, 180, 32, {
				columnGroup: 1,
				rowGroup: 3,
				primary: true,
			}),
			node(8, 370, 191, 60, 24, { columnGroup: 1, rowGroup: 3 }),
		]);
		// Inside card A, l moves from primary (3) to foot button (4), then crosses to column 1 card C (7).
		expect(stepHorizontal(rows, 3, 1, false)).toBe(4);
		expect(stepHorizontal(rows, 4, 1, false)).toBe(7);
		// Crossing back left from column 1 card C (center ~185) picks card B (center ~190).
		expect(stepHorizontal(rows, 7, -1, false)).toBe(5);
		// Stepping up from column 1 enters ungrouped top toolbar.
		expect(stepVertical(rows, 7, -1, false)).toBe(0);
		// Stepping down from ungrouped toolbar enters leftmost column card A primary.
		expect(stepVertical(rows, 0, 1, false)).toBe(3);
	});

	it("jumps half-page and edges in vertical sequences", () => {
		const rows = groupRows(
			Array.from({ length: 10 }, (_, index) =>
				node(index, 10, index * 50, 200, 36),
			),
		);
		expect(stepHalfPage(rows, 0, 1, 150)).toBe(3);
		expect(stepHalfPage(rows, 8, 1, 150)).toBe(9);
		expect(stepHalfPage(rows, 9, 1, 150)).toBeUndefined();
		expect(stepHalfPage(rows, 5, -1, 150)).toBe(2);
		expect(stepHalfPage(rows, 0, -1, 150)).toBeUndefined();
		expect(jumpEdge(rows, 4, "first")).toBe(0);
		expect(jumpEdge(rows, 4, "last")).toBe(9);
	});

	it("wraps horizontally and vertically only when enabled", () => {
		const rows = groupRows([node(0, 10, 10, 60, 24), node(1, 80, 10, 60, 24)]);
		expect(stepHorizontal(rows, 1, 1, true)).toBe(0);
		expect(stepHorizontal(rows, 0, -1, true)).toBe(1);
		expect(stepHorizontal(rows, 1, 1, false)).toBeUndefined();
	});

	it("isolates scrolled list items from fixed toolbars and footers via scrollGroup", () => {
		// Fixed toolbar at y=10..38, scroll zone starts at zoneTop=50 (scrolled by 120px),
		// fixed footer at y=400..428. Even though scrolled rows have viewport rect.top
		// above or overlapping the toolbar, scrollGroup keeps toolbar < list < footer.
		const rows = groupRows([
			node(0, 10, 10, 60, 28, { primary: true }), // toolbar Open
			node(1, 80, 10, 60, 28), // toolbar Closed
			node(2, 10, -70, 200, 28, {
				scrollGroup: 1,
				zoneTop: 50,
				localTop: 0,
				localBottom: 28,
				primary: true,
			}),
			node(3, 10, 10, 200, 28, {
				// overlaps toolbar in viewport coords, must NOT merge with toolbar
				scrollGroup: 1,
				zoneTop: 50,
				localTop: 80,
				localBottom: 108,
				primary: true,
			}),
			node(4, 10, 50, 200, 28, {
				scrollGroup: 1,
				zoneTop: 50,
				localTop: 120,
				localBottom: 148,
				primary: true,
			}),
			node(5, 10, 400, 200, 28, { primary: true }), // footer below scroll zone
		]);
		expect(rows.map((row) => row.items.map((item) => item.index))).toEqual([
			[0, 1],
			[2],
			[3],
			[4],
			[5],
		]);
		expect(stepVertical(rows, 0, 1, false)).toBe(2);
		expect(stepVertical(rows, 2, -1, false)).toBe(0);
		expect(stepVertical(rows, 3, -1, false)).toBe(2);
		expect(stepVertical(rows, 4, 1, false)).toBe(5);
		expect(stepVertical(rows, 5, -1, false)).toBe(4);
		expect(jumpEdge(rows, 3, "first")).toBe(0);
		expect(jumpEdge(rows, 0, "last")).toBe(5);
		expect(stepHalfPage(rows, 2, 1, 100)).toBe(4);
		expect(stepHalfPage(rows, 4, -1, 100)).toBe(2);
	});
});
