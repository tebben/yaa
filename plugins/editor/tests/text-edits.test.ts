import { describe, expect, it } from "vitest";
import { type TextEdit, textEdits } from "../text-edits.ts";

const apply = (before: string, edits: readonly TextEdit[]) =>
	edits.reduceRight(
		(text, { start, end, text: added }) =>
			text.slice(0, start) + added + text.slice(end),
		before,
	);

const edits = (before: string, after: string) => {
	const found = textEdits(before, after);
	expect(apply(before, found)).toBe(after);
	return found;
};

describe("textEdits", () => {
	it("edits nothing when the text is the same", () => {
		expect(textEdits("a\nb\n", "a\nb\n")).toEqual([]);
	});

	it("leaves the lines between two changes alone", () => {
		expect(edits("a\nb\nc\nd\ne\n", "A\nb\nc\nd\nE\n")).toEqual([
			{ start: 0, end: 1, text: "A" },
			{ start: 8, end: 9, text: "E" },
		]);
	});

	it("changes only the part of a line that differs", () => {
		expect(edits("const one = 1;\n", "const one = 10;\n")).toEqual([
			{ start: 13, end: 13, text: "0" },
		]);
	});

	it("inserts and removes whole lines", () => {
		expect(edits("a\nc\n", "a\nb\nc\n")).toEqual([
			{ start: 2, end: 2, text: "b\n" },
		]);
		expect(edits("a\nb\nc", "a\nc")).toEqual([{ start: 2, end: 4, text: "" }]);
		edits("a", "a\nb");
		edits("a\nb\n", "");
	});

	it("never cuts a character or a CRLF in two", () => {
		expect(edits("x😀\n", "x😁\n")).toEqual([{ start: 1, end: 3, text: "😁" }]);
		expect(edits("a\r\n", "a\n")).toEqual([{ start: 1, end: 3, text: "\n" }]);
	});

	it("still gets there when too much differs to compare line by line", () => {
		const many = (word: string) =>
			Array.from({ length: 6000 }, (_, line) => `${word} ${line}\n`).join("");
		expect(edits(`same\n${many("old")}`, `same\n${many("new")}`)).toHaveLength(
			1,
		);
	});
});
