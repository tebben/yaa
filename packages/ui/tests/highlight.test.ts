import { describe, expect, it } from "vitest";
import { highlightParts, positionSpans, sliceSpans } from "../highlight.ts";

describe("highlightParts", () => {
	it("splits a text around its spans", () => {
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

describe("positionSpans", () => {
	it("joins neighbouring positions", () => {
		expect(positionSpans([1, 2, 3, 7])).toEqual([
			{ start: 1, end: 4 },
			{ start: 7, end: 8 },
		]);
	});
});

describe("sliceSpans", () => {
	it("keeps the spans of a piece, counted from its start", () => {
		const spans = [
			{ start: 0, end: 2 },
			{ start: 4, end: 7 },
		];
		expect(sliceSpans(spans, 5, 9)).toEqual([{ start: 0, end: 2 }]);
	});
});
