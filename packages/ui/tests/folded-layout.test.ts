import { Orientation } from "dockview-core";
import { describe, expect, it } from "vitest";
import {
	distributeSizes,
	type FoldGrid,
	type FoldGridNode,
	groupSizeIn,
	restoreFoldedGrid,
	verticalFoldSlots,
	verticalSiblingsOf,
} from "../dock.ts";

const leaf = (id: string, size: number, visible?: boolean): FoldGridNode => ({
	type: "leaf",
	data: { id },
	size,
	...(visible === undefined ? {} : { visible }),
});

const branch = (size: number, ...data: FoldGridNode[]): FoldGridNode => ({
	type: "branch",
	data,
	size,
});

const grid = (
	root: FoldGridNode,
	orientation: Orientation = Orientation.HORIZONTAL,
): FoldGrid => ({ root, orientation });

describe("distributeSizes", () => {
	it("splits a total proportionally into integers that sum exactly", () => {
		expect(distributeSizes([250, 350], 728)).toEqual([303, 425]);
		expect(distributeSizes([1, 1, 1], 100)).toEqual([34, 33, 33]);
	});

	it("splits equally when every weight is zero", () => {
		expect(distributeSizes([0, 0], 101)).toEqual([51, 50]);
	});
});

describe("verticalFoldSlots", () => {
	it("finds folded groups stacked vertically with flexible siblings", () => {
		const layout = grid(
			branch(
				800,
				branch(300, leaf("issue", 300), leaf("git", 500)),
				leaf("editor", 700),
			),
		);
		const slots = verticalFoldSlots(layout, new Set(["issue"]));
		expect(slots.get("issue")).toEqual({
			groupId: "issue",
			size: 300,
			total: 800,
			visibleCount: 2,
			flexibleSiblings: [{ groupId: "git", size: 500 }],
		});
	});

	it("skips a group with no vertical sibling, such as a full-height column", () => {
		const layout = grid(branch(800, leaf("issue", 300), leaf("editor", 700)));
		expect(verticalFoldSlots(layout, new Set(["issue"])).size).toBe(0);
	});

	it("keeps the last group open when every visible vertical sibling wants to fold", () => {
		const layout = grid(
			branch(
				800,
				branch(300, leaf("issue", 300), leaf("ticket", 500)),
				leaf("editor", 700),
			),
		);
		const slots = verticalFoldSlots(layout, new Set(["issue", "ticket"]));
		expect([...slots.keys()]).toEqual(["issue"]);
		expect(slots.get("issue")?.flexibleSiblings).toEqual([
			{ groupId: "ticket", size: 500 },
		]);
		const insisting = verticalFoldSlots(
			layout,
			new Set(["issue", "ticket"]),
			new Set(["ticket"]),
		);
		expect([...insisting.keys()]).toEqual(["ticket"]);
	});

	it("skips hidden siblings when checking for a flexible vertical neighbour", () => {
		const layout = grid(
			branch(
				800,
				branch(300, leaf("issue", 800), leaf("git", 500, false)),
				leaf("editor", 700, false),
			),
		);
		expect(verticalFoldSlots(layout, new Set(["issue"])).size).toBe(0);
	});
});

describe("restoreFoldedGrid", () => {
	it("restores a folded group's stored height share without altering widths", () => {
		const folded = grid(
			branch(
				800,
				branch(340, leaf("issue", 74), leaf("git", 726)),
				leaf("editor", 660),
			),
		);
		const restored = restoreFoldedGrid(folded, new Map([["issue", 350 / 800]]));
		expect(restored).toEqual(
			branch(
				800,
				branch(340, leaf("issue", 350), leaf("git", 450)),
				leaf("editor", 660),
			),
		);
	});

	it("scales multiple flexible vertical siblings proportionally while preserving their ratio", () => {
		const folded = grid(
			branch(
				800,
				branch(300, leaf("files", 303), leaf("issue", 72), leaf("git", 425)),
				leaf("editor", 700),
			),
		);
		const restored = restoreFoldedGrid(folded, new Map([["issue", 0.25]]));
		expect(restored).toEqual(
			branch(
				800,
				branch(300, leaf("files", 250), leaf("issue", 200), leaf("git", 350)),
				leaf("editor", 700),
			),
		);
	});

	it("keeps a user resize of sibling panels while restoring the folded panel's share", () => {
		const folded = grid(
			branch(
				800,
				branch(300, leaf("files", 500), leaf("issue", 72), leaf("git", 228)),
				leaf("editor", 700),
			),
		);
		const restored = restoreFoldedGrid(folded, new Map([["issue", 0.25]]));
		expect(restored).toEqual(
			branch(
				800,
				branch(300, leaf("files", 412), leaf("issue", 200), leaf("git", 188)),
				leaf("editor", 700),
			),
		);
	});

	it("preserves stored share proportionally when the window height changes", () => {
		const resized = grid(
			branch(
				1000,
				branch(300, leaf("issue", 74), leaf("git", 926)),
				leaf("editor", 700),
			),
		);
		const restored = restoreFoldedGrid(
			resized,
			new Map([["issue", 350 / 800]]),
		);
		expect(restored).toEqual(
			branch(
				1000,
				branch(300, leaf("issue", 438), leaf("git", 562)),
				leaf("editor", 700),
			),
		);
	});
});

describe("verticalSiblingsOf and groupSizeIn", () => {
	it("returns the vertical siblings excluding other folded groups and reads leaf sizes", () => {
		const layout = grid(
			branch(
				800,
				branch(300, leaf("files", 300), leaf("issue", 100), leaf("git", 400)),
				leaf("editor", 700),
			),
		);
		expect(verticalSiblingsOf(layout, "issue", new Set())).toEqual({
			total: 800,
			size: 100,
			siblings: [
				{ groupId: "files", size: 300 },
				{ groupId: "git", size: 400 },
			],
		});
		expect(groupSizeIn(layout, "issue")).toBe(100);
		expect(groupSizeIn(layout, "missing")).toBeUndefined();
	});
});
