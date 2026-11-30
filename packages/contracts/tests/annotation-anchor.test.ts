import { describe, expect, it } from "vitest";
import { locate, snippetAt, textLines } from "../annotation-anchor.ts";

const file = textLines(
	[
		"class Cache {",
		"  get(key) {",
		"    return this.map.get(id(key));",
		"  }",
		"",
		"  set(key, value) {",
		"    this.map.set(id(key), value);",
		"  }",
		"}",
	].join("\n"),
);

const edit = (at: number, remove: number, ...added: string[]) =>
	file.toSpliced(at - 1, remove, ...added);

describe("snippetAt", () => {
	it("keeps the lines with up to three around them", () => {
		expect(snippetAt(file, 2, 3)).toEqual({
			before: ["class Cache {"],
			lines: ["  get(key) {", "    return this.map.get(id(key));"],
			after: ["  }", "", "  set(key, value) {"],
		});
	});
});

describe("locate", () => {
	const line = snippetAt(file, 3, 3);

	it("follows lines that moved", () => {
		expect(locate(line, edit(1, 0, "// A", "// B"), 3)).toBe(5);
		expect(locate(line, textLines(file.join("\r\n")), 3)).toBe(3);
	});

	it("finds lines whose surroundings all changed, if they are in one place", () => {
		expect(locate(line, ["a", line.lines[0] ?? "", "b"], 3)).toBe(2);
	});

	it("loses lines that changed", () => {
		expect(
			locate(line, edit(3, 1, "    return this.map.get(key);"), 3),
		).toBeUndefined();
	});

	it("picks among copies by the lines around them, then the nearest", () => {
		const brace = snippetAt(file, 8, 8);
		expect(locate(brace, edit(1, 0, "// A"), 8)).toBe(9);
		const twice = [...file, ...file];
		expect(locate(line, twice, 3)).toBe(3);
		expect(locate(line, twice, 11)).toBe(12);
	});

	it("does not guess among copies with nothing around them as it was", () => {
		const copy = line.lines[0] ?? "";
		expect(locate(line, ["a", copy, "b", copy], 2)).toBeUndefined();
	});

	it("does not take a lone brace in new surroundings for the same one", () => {
		expect(locate(snippetAt(file, 4, 4), ["a", "  }", "b"], 4)).toBeUndefined();
	});
});
