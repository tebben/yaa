import {
	activeView,
	firstViews,
	kindsInViews,
	kindsOf,
	withLayout,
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
});
