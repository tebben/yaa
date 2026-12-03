import { describe, expect, it } from "vitest";
import { isClosed, matchesIssue } from "../issues.ts";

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

describe("isClosed", () => {
	it("reads the state, or the category of a tracker that has one", () => {
		expect(isClosed({ state: "closed" })).toBe(true);
		expect(isClosed({ state: "Done", stateCategory: "done" })).toBe(true);
		expect(isClosed({ state: "open", stateCategory: "todo" })).toBe(false);
		expect(isClosed({ state: "open" })).toBe(false);
	});
});
