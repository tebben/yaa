import {
	activeView,
	besideDeleted,
	cleared,
	duplicated,
	firstViews,
	kindsInViews,
	kindsOf,
	moved,
	withLayout,
	withPlacement,
} from "@yaa/web/view-list";
import { describe, expect, it } from "vitest";

const layout = (...kinds: string[]) =>
	JSON.stringify({
		grid: {
			root: {
				type: "branch",
				data: [{ type: "leaf", data: { id: "1", views: kinds } }],
			},
			width: 100,
			height: 100,
			orientation: "HORIZONTAL",
		},
		panels: Object.fromEntries(kinds.map((id) => [id, { id }])),
	});

const view = (id: string, over: Partial<(typeof firstViews)[number]> = {}) => ({
	id,
	name: id,
	preset: null,
	layout: null,
	...over,
});

describe("view kinds", () => {
	it("are the saved layout's panels, or else the preset's", () => {
		expect(
			kindsOf(view("a", { preset: "code", layout: layout("files") })),
		).toEqual(["files"]);
		expect(kindsOf(view("a", { preset: "code" }))).toContain("editor");
		expect(kindsOf(view("a"))).toEqual([]);
		expect(kindsOf(view("a", { preset: "code", layout: "broken" }))).toContain(
			"editor",
		);
	});

	it("count a panel of any view as the project's", () => {
		const views = [view("a", { layout: layout("files") }), ...firstViews];
		expect(kindsInViews(views)).toEqual(
			new Set(["files", "git", "editor", "chat", "terminal"]),
		);
	});
});

describe("active view", () => {
	const views = [view("a"), view("b")];

	it("is the one the worktree last showed, else the first", () => {
		expect(activeView({ views, active: { w: "b" } }, "w")?.id).toBe("b");
		expect(activeView({ views, active: { w: "gone" } }, "w")?.id).toBe("a");
		expect(activeView({ views, active: {} }, "w")?.id).toBe("a");
	});

	it("keeps the others when one view's layout changes", () => {
		expect(withLayout(views, "b", "text")).toEqual([
			view("a"),
			view("b", { layout: "text" }),
		]);
	});

	it("remembers where a closed panel stood, until the view starts over", () => {
		const placement = { edge: "right" as const, width: 300, height: 800 };
		const placed = withPlacement(views, "b", "chat", placement);
		expect(placed[0]).toEqual(view("a"));
		expect(placed[1]?.placements).toEqual({ chat: placement });
		expect(cleared(placed, "b")[1]).toEqual(view("b", { layout: null }));
	});
});

describe("managing views", () => {
	const views = [view("a"), view("b"), view("c")];
	const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);

	it("moves one to a position, keeping the others in order", () => {
		expect(ids(moved(views, "a", 2))).toEqual(["b", "c", "a"]);
		expect(ids(moved(views, "c", 0))).toEqual(["c", "a", "b"]);
		expect(ids(moved(views, "gone", 0))).toEqual(["a", "b", "c"]);
	});

	it("puts a copy after the one copied", () => {
		const list = duplicated(views, "b", "d");
		expect(ids(list)).toEqual(["a", "b", "d", "c"]);
		expect(list[2]?.name).toBe("b copy");
	});

	it("shows a neighbour of a deleted view, and keeps the last one", () => {
		expect(besideDeleted(views, "b")?.id).toBe("a");
		expect(besideDeleted(views, "a")?.id).toBe("b");
		expect(besideDeleted([view("a")], "a")).toBeUndefined();
	});
});
