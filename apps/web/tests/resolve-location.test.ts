import { describe, expect, it } from "vitest";
import { type KnownPlaces, resolveLocation } from "../navigation-history.ts";

const known = (over: Partial<KnownPlaces> = {}): KnownPlaces => ({
	projects: [
		{
			id: "p1",
			worktrees: [
				{ id: "w1", archived: false },
				{ id: "w2", archived: true },
			],
		},
	],
	views: (worktree) => (worktree === "w1" ? [{ id: "v1" }, { id: "v2" }] : []),
	currentView: (worktree) => (worktree === "w1" ? "v2" : undefined),
	settingsPages: [{ id: "general" }],
	sections: [{ id: "projects" }, { id: "logs" }],
	...over,
});

describe("a history entry, resolved", () => {
	it("is gone with its project, worktree, settings page or section", () => {
		expect(
			resolveLocation({ kind: "overview", project: "p9" }, known()),
		).toBeUndefined();
		expect(
			resolveLocation(
				{ kind: "worktree", project: "p1", worktree: "w2" },
				known(),
			),
		).toBeUndefined();
		expect(
			resolveLocation({ kind: "settings", page: "gone" }, known()),
		).toBeUndefined();
		expect(
			resolveLocation({ kind: "section", section: "gone" }, known()),
		).toBeUndefined();
	});

	it("keeps a worktree's view while it is open, else shows the current one", () => {
		const entry = {
			kind: "worktree" as const,
			project: "p1",
			worktree: "w1",
			view: "v1",
		};
		expect(resolveLocation(entry, known())).toBe(entry);
		expect(resolveLocation({ ...entry, view: "closed" }, known())).toEqual({
			...entry,
			view: "v2",
		});
		expect(
			resolveLocation(
				{ ...entry, view: "closed" },
				known({ currentView: () => undefined }),
			),
		).toEqual(entry);
	});

	it("keeps a worktree whose views are not open yet as it was", () => {
		const entry = {
			kind: "worktree" as const,
			project: "p1",
			worktree: "w1",
			view: "v9",
		};
		expect(resolveLocation(entry, known({ views: () => [] }))).toBe(entry);
	});

	it("goes to the empty Projects section only while there are no projects", () => {
		const entry = { kind: "section" as const, section: "projects" };
		expect(resolveLocation(entry, known())).toBeUndefined();
		expect(resolveLocation(entry, known({ projects: [] }))).toBe(entry);
		expect(
			resolveLocation({ kind: "section", section: "logs" }, known()),
		).toEqual({ kind: "section", section: "logs" });
	});
});
