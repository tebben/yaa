import { describe, expect, it } from "vitest";
import {
	detectIndent,
	enclosingLines,
	foldEnd,
	indentColumns,
} from "../indentation.ts";

const fallback = { insertSpaces: true, tabSize: 4 };

describe("detectIndent", () => {
	it("reads tabs, or the step most lines move by", () => {
		expect(
			detectIndent(["a {", "\tb {", "\t\tc", "\t}", "}"], fallback),
		).toEqual({ insertSpaces: false, tabSize: 4 });
		expect(
			detectIndent(["a:", "  b:", "    c: 1", "  d: 2"], fallback),
		).toEqual({ insertSpaces: true, tabSize: 2 });
	});

	it("keeps the fallback for a text that does not say", () => {
		expect(detectIndent(["a", "b", ""], fallback)).toBe(fallback);
		// One space is a comment's continuation, not a step.
		expect(detectIndent(["/**", " * a", " */"], fallback)).toBe(fallback);
	});
});

describe("indentColumns", () => {
	it("counts a tab to the next tab stop", () => {
		expect(indentColumns("    a", 4)).toBe(4);
		expect(indentColumns("\t\ta", 4)).toBe(8);
		expect(indentColumns("  \ta", 4)).toBe(4);
		expect(indentColumns("a", 4)).toBe(0);
	});
});

describe("foldEnd", () => {
	const lines = ["a {", "  b {", "", "    c", "  }", "}", "d"];
	const at = (index: number) => lines[index];

	it("folds the deeper lines that follow, blank ones between them included", () => {
		expect(foldEnd(at, 0, 2)).toBe(4);
		expect(foldEnd(at, 1, 2)).toBe(3);
	});

	it("folds nothing where the next line is not deeper", () => {
		expect(foldEnd(at, 3, 2)).toBeUndefined();
		expect(foldEnd(at, 5, 2)).toBeUndefined();
		expect(foldEnd(at, 2, 2)).toBeUndefined();
		expect(foldEnd(at, 6, 2)).toBeUndefined();
	});
});

describe("enclosingLines", () => {
	const lines = [
		"class A {",
		"  one() {",
		"    if (x)",
		"    {",
		"      a;",
		"",
		"      b;",
		"    }",
		"  }",
		"}",
	];
	const at = (index: number) => lines[index];

	it("lists the lines a line is inside of, outermost first", () => {
		expect(enclosingLines(at, 6, 2, 5)).toEqual([0, 1]);
		expect(enclosingLines(at, 2, 2, 5)).toEqual([0, 1]);
		expect(enclosingLines(at, 0, 2, 5)).toEqual([]);
	});

	it("takes a blank line as the next line with text, and keeps the nearest", () => {
		expect(enclosingLines(at, 5, 2, 5)).toEqual([0, 1]);
		expect(enclosingLines(at, 6, 2, 1)).toEqual([1]);
	});
});
