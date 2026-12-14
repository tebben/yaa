import { describe, expect, it } from "vitest";
import {
	EMPTY_HISTORY,
	MAX_HISTORY,
	type NavigationHistory,
	type NavigationLocation,
	recordLocation,
	stepHistory,
} from "../navigation-history.ts";

const overview = (project: string): NavigationLocation => ({
	kind: "overview",
	project,
});

const worktree = (
	project: string,
	id: string,
	view?: string,
): NavigationLocation =>
	view === undefined
		? { kind: "worktree", project, worktree: id }
		: { kind: "worktree", project, worktree: id, view };

const settings = (page: string): NavigationLocation => ({
	kind: "settings",
	page,
});

const section = (id: string, path?: string): NavigationLocation =>
	path === undefined
		? { kind: "section", section: id }
		: { kind: "section", section: id, path };

const identity = (entry: NavigationLocation) => entry;

describe("recordLocation", () => {
	it("records distinct locations across all kinds and ignores consecutive duplicates", () => {
		const places = [
			overview("p1"),
			worktree("p1", "w1", "v1"),
			worktree("p1", "w1", "v2"),
			settings("appearance"),
			settings("keyboard"),
			section("notes"),
		];
		let history = EMPTY_HISTORY;
		for (const place of places) {
			history = recordLocation(history, place);
			history = recordLocation(history, place);
		}
		expect(history.entries).toEqual(places);
		expect(history.index).toBe(places.length - 1);
	});

	it("refines a worktree entry when its view loads without truncating forward history", () => {
		let history = recordLocation(EMPTY_HISTORY, worktree("p1", "w1"));
		history = recordLocation(history, settings("appearance"));
		const back = stepHistory(history, -1, identity);
		expect(back).toBeDefined();
		if (back === undefined) return;

		const refined = recordLocation(back.history, worktree("p1", "w1", "v1"));
		expect(refined.entries).toEqual([
			worktree("p1", "w1", "v1"),
			settings("appearance"),
		]);
		expect(refined.index).toBe(0);

		const ignored = recordLocation(refined, worktree("p1", "w1"));
		expect(ignored).toBe(refined);
	});

	it("records each page a section shows, refining its entry once the section says which", () => {
		let history = recordLocation(EMPTY_HISTORY, worktree("p1", "w1", "v1"));
		history = recordLocation(history, section("knowledge"));
		history = recordLocation(history, section("knowledge", "search"));
		history = recordLocation(history, section("knowledge", "document/7"));
		expect(history.entries).toEqual([
			worktree("p1", "w1", "v1"),
			section("knowledge", "search"),
			section("knowledge", "document/7"),
		]);

		const back = stepHistory(history, -1, identity);
		expect(back?.target).toEqual(section("knowledge", "search"));
		if (back === undefined) return;
		// The section mounting again before it says its page keeps the entry.
		expect(recordLocation(back.history, section("knowledge"))).toBe(
			back.history,
		);
	});

	it("lets a section's page take the place of its current entry when it replaces", () => {
		let history = recordLocation(
			EMPTY_HISTORY,
			section("knowledge", "space/a"),
		);
		history = recordLocation(history, section("knowledge", "space/a?doc=1"));
		history = recordLocation(history, section("knowledge", "space/a?doc=2"), {
			replace: true,
		});
		expect(history.entries).toEqual([
			section("knowledge", "space/a"),
			section("knowledge", "space/a?doc=2"),
		]);

		// Replacing never reaches over another place's entry.
		history = recordLocation(history, settings("appearance"));
		history = recordLocation(history, section("knowledge", "search"), {
			replace: true,
		});
		expect(history.entries.slice(-2)).toEqual([
			settings("appearance"),
			section("knowledge", "search"),
		]);
	});

	it("truncates forward history when visiting a new location after going back", () => {
		let history = recordLocation(EMPTY_HISTORY, worktree("p1", "w1", "v1"));
		history = recordLocation(history, settings("appearance"));
		history = recordLocation(history, settings("keyboard"));
		const back = stepHistory(history, -1, identity);
		expect(back?.target).toEqual(settings("appearance"));
		if (back === undefined) return;

		const branched = recordLocation(back.history, overview("p1"));
		expect(branched.entries).toEqual([
			worktree("p1", "w1", "v1"),
			settings("appearance"),
			overview("p1"),
		]);
		expect(branched.index).toBe(2);
	});

	it("caps the history at MAX_HISTORY while keeping the index at the newest entry", () => {
		let history: NavigationHistory = EMPTY_HISTORY;
		for (let i = 0; i < MAX_HISTORY + 15; i += 1) {
			history = recordLocation(history, settings(`page-${i}`));
		}
		expect(history.entries).toHaveLength(MAX_HISTORY);
		expect(history.entries[0]).toEqual(settings("page-15"));
		expect(history.entries.at(-1)).toEqual(
			settings(`page-${MAX_HISTORY + 14}`),
		);
		expect(history.index).toBe(MAX_HISTORY - 1);
	});
});

describe("stepHistory", () => {
	it("steps backward and forward across multiple entries and stops at ends", () => {
		let history = recordLocation(EMPTY_HISTORY, worktree("p1", "w1", "v1"));
		history = recordLocation(history, settings("appearance"));
		history = recordLocation(history, section("notes"));

		expect(stepHistory(history, 1, identity)).toBeUndefined();

		const b1 = stepHistory(history, -1, identity);
		expect(b1?.target).toEqual(settings("appearance"));
		if (b1 === undefined) return;

		const b2 = stepHistory(b1.history, -1, identity);
		expect(b2?.target).toEqual(worktree("p1", "w1", "v1"));
		if (b2 === undefined) return;

		expect(stepHistory(b2.history, -1, identity)).toBeUndefined();

		const f1 = stepHistory(b2.history, 1, identity);
		expect(f1?.target).toEqual(settings("appearance"));
		if (f1 === undefined) return;

		const f2 = stepHistory(f1.history, 1, identity);
		expect(f2?.target).toEqual(section("notes"));
		expect(f2?.history.index).toBe(2);
	});

	it("skips unavailable entries, skips entries resolving to current, and updates deleted views", () => {
		let history = recordLocation(EMPTY_HISTORY, worktree("p1", "w1", "v1"));
		history = recordLocation(history, worktree("p1", "w1", "deleted-view"));
		history = recordLocation(history, overview("removed-project"));
		history = recordLocation(history, worktree("p1", "archived", "v1"));
		history = recordLocation(history, section("unloaded-plugin"));
		history = recordLocation(history, settings("appearance"));

		const current = worktree("p1", "w1", "v1");
		// Start at settings("appearance"), with `current` simulated as w1/v1 after
		// stepping: skipping unloaded-plugin, archived, removed-project, and
		// deleted-view (which resolves to w1/v1 == current) should stop or skip.
		const resolve = (
			entry: NavigationLocation,
		): NavigationLocation | undefined => {
			if (entry.kind === "overview" && entry.project === "removed-project") {
				return undefined;
			}
			if (entry.kind === "worktree" && entry.worktree === "archived") {
				return undefined;
			}
			if (entry.kind === "section" && entry.section === "unloaded-plugin") {
				return undefined;
			}
			if (entry.kind === "worktree" && entry.view === "deleted-view") {
				return worktree(entry.project, entry.worktree, "v1");
			}
			return entry;
		};

		// First step from index 5 when current is settings("appearance"):
		// skips 4, 3, 2, lands on 1 (deleted-view) and rewrites it to fallback v1.
		const step = stepHistory(history, -1, resolve, settings("appearance"));
		expect(step?.target).toEqual(worktree("p1", "w1", "v1"));
		expect(step?.history.index).toBe(1);
		expect(step?.history.entries[1]).toEqual(worktree("p1", "w1", "v1"));

		// Stepping back from index 1 while current is w1/v1 skips index 0 (also w1/v1).
		if (step !== undefined) {
			expect(stepHistory(step.history, -1, resolve, current)).toBeUndefined();
		}
	});
});
