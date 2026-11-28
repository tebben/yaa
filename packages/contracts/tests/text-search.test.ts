import { describe, expect, it } from "vitest";
import { textQuery, textSearchResult } from "../text-search.ts";

const query = {
	text: "open",
	matchCase: false,
	wholeWord: false,
	regex: false,
	hidden: true,
	ignored: false,
};

describe("text search schemas", () => {
	it("accepts a query and each kind of result", () => {
		expect(textQuery.safeParse(query).success).toBe(true);
		for (const result of [
			{ kind: "matches", matches: [], truncated: false },
			{ kind: "invalid", message: "unclosed group" },
			{ kind: "superseded" },
		]) {
			expect(textSearchResult.safeParse(result).success).toBe(true);
		}
	});

	it("refuses an empty query, one of more than a line, and a missing toggle", () => {
		for (const text of ["", "a\nb", "a\r"]) {
			expect(textQuery.safeParse({ ...query, text }).success).toBe(false);
		}
		const { hidden, ...partial } = query;
		expect(textQuery.safeParse(partial).success).toBe(false);
	});

	it("refuses a match without a line from 1", () => {
		const match = {
			path: "a.ts",
			line: 0,
			column: 1,
			length: 1,
			excerpt: "a",
			highlights: [],
			ranges: [],
		};
		expect(
			textSearchResult.safeParse({
				kind: "matches",
				matches: [match],
				truncated: false,
			}).success,
		).toBe(false);
	});
});
