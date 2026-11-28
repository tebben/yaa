import { describe, expect, it } from "vitest";
import { highlightParts, indexOfPlace, shortPath } from "../search-rows.ts";

describe("shortPath", () => {
	const path = "plugins/editor/lib/search/search-rows.ts";

	it("leaves a path that fits, or has no middle folders, as it is", () => {
		expect(shortPath(path, 60)).toBe(path);
		expect(shortPath("plugins/a-very-long-file-name.ts", 10)).toBe(
			"plugins/a-very-long-file-name.ts",
		);
	});

	it("cuts middle folders, keeping what fits before the file name", () => {
		expect(shortPath(path, 34)).toBe("plugins/…/search/search-rows.ts");
		expect(shortPath(path, 10)).toBe("plugins/…/search-rows.ts");
	});
});

describe("highlightParts", () => {
	it("splits an excerpt around its highlights", () => {
		expect(
			highlightParts("a foo b foo", [
				{ start: 2, end: 5 },
				{ start: 8, end: 11 },
			]),
		).toEqual([
			{ text: "a ", marked: false },
			{ text: "foo", marked: true },
			{ text: " b ", marked: false },
			{ text: "foo", marked: true },
		]);
		expect(highlightParts("plain", [])).toEqual([
			{ text: "plain", marked: false },
		]);
	});
});

describe("indexOfPlace", () => {
	const matches = [
		{ path: "a", line: 1 },
		{ path: "b", line: 2 },
		{ path: "b", line: 5 },
	];

	it("finds the kept path and line, else the first", () => {
		expect(indexOfPlace(matches, { path: "b", line: 5 })).toBe(2);
		expect(indexOfPlace(matches, { path: "b", line: 3 })).toBe(0);
		expect(indexOfPlace(matches, null)).toBe(0);
	});
});
