import { describe, expect, it } from "vitest";
import { capturePlacement, reopening } from "../dock.ts";

// Files over Git | Editor over Terminal | Chat, as dockview saves it.
const leaf = (id: string, views: string[] = [id]) => ({
	type: "leaf" as const,
	data: { id, views },
});
const branch = (...data: ReturnType<typeof leaf>[]) => ({
	type: "branch" as const,
	data,
});
const layout = (root: { type: "branch"; data: unknown[] }) =>
	({
		grid: { root, width: 1000, height: 800, orientation: "HORIZONTAL" },
		panels: {},
	}) as unknown as Parameters<typeof capturePlacement>[3];
const code = layout({
	type: "branch",
	data: [
		branch(leaf("files"), leaf("git")),
		branch(leaf("editor"), leaf("terminal")),
		leaf("chat"),
	],
});
const size = { width: 300, height: 200 };

describe("capturePlacement", () => {
	it("remembers the tab it had and the tabs it shared", () => {
		const tabs = layout({
			type: "branch",
			data: [leaf("g", ["editor", "terminal", "git"]), leaf("chat")],
		});
		expect(capturePlacement("terminal", "g", size, tabs)).toEqual({
			tabbed: { with: ["editor", "git"], index: 1 },
			...size,
		});
	});

	it("remembers the panel it was stacked with, and on which side", () => {
		expect(capturePlacement("files", "files", size, code)).toEqual({
			beside: { kinds: ["git"], side: "above" },
			...size,
		});
		expect(capturePlacement("terminal", "terminal", size, code)).toEqual({
			beside: { kinds: ["editor"], side: "below" },
			...size,
		});
	});

	it("remembers the edge of the grid for a whole column", () => {
		expect(capturePlacement("chat", "chat", size, code)).toEqual({
			edge: "right",
			...size,
		});
		const first = layout({ type: "branch", data: [leaf("a"), leaf("b")] });
		expect(capturePlacement("a", "a", size, first)).toEqual({
			edge: "left",
			...size,
		});
		const only = layout({ type: "branch", data: [leaf("a")] });
		expect(capturePlacement("a", "a", size, only)).toEqual({
			edge: "right",
			...size,
		});
	});

	it("remembers only its size when its group is not in the layout", () => {
		expect(capturePlacement("x", "gone", size, code)).toEqual(size);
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
