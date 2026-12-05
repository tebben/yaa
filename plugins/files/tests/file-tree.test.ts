import { describe, expect, it } from "vitest";
import {
	buildTree,
	filterFiles,
	type Listing,
	stickyRows,
	visibleRows,
} from "../tree.ts";

const listing = (patch: Partial<Listing>): Listing => ({
	files: [],
	folders: [],
	ignored: [],
	changes: [],
	...patch,
});

const shown = (rows: ReturnType<typeof visibleRows>) =>
	rows.map(({ label, depth, status }) =>
		[`${"  ".repeat(depth)}${label}`, status].filter(Boolean).join(" "),
	);

describe("file tree", () => {
	it("nests files under their folders, folders first, as far as expanded", () => {
		const tree = buildTree(
			listing({ files: ["b.ts", "src/deep/a.ts", "src/c.ts", "a.ts"] }),
			new Map(),
		);
		expect(shown(visibleRows(tree, new Set(["src"])))).toEqual([
			"src",
			"  deep",
			"  c.ts",
			"a.ts",
			"b.ts",
		]);
	});

	it("marks changed files and the folders holding them, leaving out deleted ones", () => {
		const tree = buildTree(
			listing({
				files: ["src/edited.ts", "src/gone.ts", "kept.ts", "old/gone.ts"],
				changes: [
					{ path: "src/edited.ts", staged: "added", unstaged: "modified" },
					{ path: "src/gone.ts", staged: null, unstaged: "deleted" },
					{ path: "old/gone.ts", staged: null, unstaged: "deleted" },
					// Removed from the index and kept on disk.
					{ path: "kept.ts", staged: "deleted", unstaged: null },
					{ path: "kept.ts", staged: null, unstaged: "untracked" },
				],
			}),
			new Map(),
		);
		const rows = visibleRows(tree, new Set(["src"]));
		expect(shown(rows)).toEqual([
			"src",
			"  edited.ts added",
			"kept.ts untracked",
		]);
		expect(rows[0]?.changed).toBe("deleted");
	});

	it("gives a folder's dot the change in it that matters most", () => {
		const tree = buildTree(
			listing({
				files: ["a/new.ts", "a/b/edited.ts", "c/new.ts", "d/both.ts"],
				changes: [
					{ path: "a/new.ts", staged: null, unstaged: "untracked" },
					{ path: "a/b/edited.ts", staged: null, unstaged: "modified" },
					{ path: "c/new.ts", staged: null, unstaged: "untracked" },
					{ path: "d/both.ts", staged: null, unstaged: "unmerged" },
				],
			}),
			new Map(),
		);
		const rows = visibleRows(tree, new Set(["a"]));
		expect(rows.map(({ path, changed }) => [path, changed])).toEqual([
			["a", "modified"],
			["a/b", "modified"],
			["a/new.ts", undefined],
			["c", "untracked"],
			["d", "conflicted"],
		]);
	});

	it("shows ignored entries and reads folders git does not list", () => {
		const tree = buildTree(
			listing({
				files: ["a.ts"],
				folders: ["vendor"],
				ignored: ["node_modules/", ".env"],
			}),
			new Map([
				["node_modules/pkg", [{ name: "index.js", folder: false }]],
				["node_modules", [{ name: "pkg", folder: true }]],
			]),
		);
		const rows = visibleRows(
			tree,
			new Set(["node_modules", "node_modules/pkg"]),
		);
		expect(shown(rows)).toEqual([
			"node_modules",
			"  pkg",
			"    index.js",
			"vendor",
			".env",
			"a.ts",
		]);
		expect(rows.map(({ ignored }) => ignored)).toEqual([
			true,
			true,
			true,
			false,
			true,
			false,
		]);
		expect(rows.find(({ label }) => label === "vendor")?.lazy).toBe(true);
	});

	it("filters files by a fuzzy match on their path, up to the limit", () => {
		const tree = buildTree(
			listing({ files: ["src/tile-cache.ts", "src/map.ts", "tiles.md"] }),
			new Map(),
		);
		expect(filterFiles(tree, "stc", 10).map(({ label }) => label)).toEqual([
			"src/tile-cache.ts",
		]);
		expect(filterFiles(tree, "t", 1)).toHaveLength(1);
	});
});

describe("sticky folders", () => {
	// a/ b/ b1 b2, then c in a, then z at the top.
	const rows = visibleRows(
		buildTree(listing({ files: ["a/b/b1", "a/b/b2", "a/c", "z"] }), new Map()),
		new Set(["a", "a/b"]),
	);
	const held = (at: number, limit = 7) =>
		stickyRows(rows, at, limit).map(({ index, top }) => [
			rows[index]?.path,
			top,
		]);

	it("holds the open folders scrolled past, outermost first", () => {
		expect(held(0)).toEqual([]);
		expect(held(0.5)).toEqual([
			["a", 0],
			["a/b", 1],
		]);
		expect(held(1)).toEqual([
			["a", 0],
			["a/b", 1],
		]);
		expect(held(1, 1)).toEqual([["a", 0]]);
	});

	it("moves a folder's row up as its end scrolls under it", () => {
		expect(held(2.5)).toEqual([
			["a", 0],
			["a/b", 0.5],
		]);
		expect(held(4)).toEqual([["a", 0]]);
		expect(held(4.5)).toEqual([["a", -0.5]]);
		expect(held(5)).toEqual([]);
	});
});
