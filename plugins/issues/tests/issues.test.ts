import { describe, expect, it } from "vitest";
import { ago, isClosed, matchesIssue, worktreeOfIssue } from "../issues.ts";

const issue = {
	key: "12",
	title: "Tiles flicker on zoom",
	labels: ["bug", "map"],
	assignee: "ann",
	author: "bo",
};

describe("matchesIssue", () => {
	it("matches everything for an empty filter", () => {
		expect(matchesIssue(issue, { query: "  " })).toBe(true);
	});

	it("needs every word, in the number, title, labels, assignee or author, without case", () => {
		expect(matchesIssue(issue, { query: "#12" })).toBe(true);
		expect(matchesIssue(issue, { query: "FLICKER zoom" })).toBe(true);
		expect(matchesIssue(issue, { query: "map ann" })).toBe(true);
		expect(matchesIssue(issue, { query: "flicker pan" })).toBe(false);
	});

	it("needs the label, assignee and author that were clicked", () => {
		expect(matchesIssue(issue, { query: "", label: "bug" })).toBe(true);
		expect(matchesIssue(issue, { query: "", label: "docs" })).toBe(false);
		expect(matchesIssue(issue, { query: "", assignee: "bo" })).toBe(false);
		expect(matchesIssue(issue, { query: "", author: "bo" })).toBe(true);
		expect(
			matchesIssue(
				{ ...issue, assignee: null },
				{ query: "", assignee: "ann" },
			),
		).toBe(false);
	});
});

describe("worktreeOfIssue", () => {
	const worktree = (index: number, tracker: string, key: string) => ({
		id: `w${index}`,
		branch: `b${index}`,
		path: "/",
		index,
		settled: false,
		issue: { tracker, key, title: "", url: "" },
	});

	it("finds the worktree of the same tracker and key, never the main checkout", () => {
		const worktrees = [
			worktree(0, "github", "12"),
			worktree(1, "gitlab", "12"),
			worktree(2, "github", "12"),
		];
		expect(worktreeOfIssue(worktrees, "github", "12")?.id).toBe("w2");
		expect(worktreeOfIssue(worktrees, "github", "13")).toBeUndefined();
	});
});

describe("ago", () => {
	const now = 1_000_000_000;
	it("names the largest unit that fits", () => {
		expect(ago(now - 5_000, now)).toBe("just now");
		expect(ago(now - 125_000, now)).toBe("2m ago");
		expect(ago(now - 3 * 3_600_000, now)).toBe("3h ago");
		expect(ago(now - 50 * 3_600_000, now)).toBe("2d ago");
		expect(ago(now + 5_000, now)).toBe("just now");
	});
});

describe("isClosed", () => {
	it("reads the state, or the category of a tracker that has one", () => {
		expect(isClosed({ state: "closed" })).toBe(true);
		expect(isClosed({ state: "Done", stateCategory: "done" })).toBe(true);
		expect(isClosed({ state: "open", stateCategory: "todo" })).toBe(false);
		expect(isClosed({ state: "open" })).toBe(false);
	});
});
