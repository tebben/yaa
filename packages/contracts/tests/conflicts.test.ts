import { describe, expect, it } from "vitest";
import {
	conflictLines,
	conflictText,
	hasConflictMarkers,
	parseConflicts,
	resolveRequest,
	sideRanges,
} from "../conflicts.ts";
import type { RepoState } from "../git.ts";

const lines = [
	"a",
	"<<<<<<< HEAD",
	"mine",
	"||||||| 123",
	"old",
	"=======",
	"theirs",
	"more",
	">>>>>>> feat",
	"z",
	"<<<<<<< HEAD",
	"=======",
	"added",
	">>>>>>> feat",
];

describe("conflict markers", () => {
	it("finds each conflict and its sides, with and without a base", () => {
		const blocks = parseConflicts(lines);
		expect(blocks).toEqual([
			{ start: 2, base: 4, middle: 6, end: 9 },
			{ start: 11, base: undefined, middle: 12, end: 14 },
		]);
		const [first] = blocks;
		if (first === undefined) throw new Error("no conflict");
		expect(conflictLines(lines, first, "current")).toEqual(["mine"]);
		expect(conflictLines(lines, first, "incoming")).toEqual(["theirs", "more"]);
		expect(
			sideRanges(lines, blocks, "incoming", [
				"a",
				"theirs",
				"more",
				"z",
				"added",
			]),
		).toEqual([
			{ start: 2, end: 3 },
			{ start: 5, end: 5 },
		]);
	});

	it("leaves a heading's underline and longer runs alone", () => {
		expect(hasConflictMarkers("a\n<<<<<<< main\nb\n")).toBe(true);
		expect(hasConflictMarkers("a\r\n>>>>>>> feat\r\n")).toBe(true);
		expect(hasConflictMarkers("Title\n=======\n<<<<<<<<<<\n")).toBe(false);
		expect(parseConflicts(["Title", "======="])).toEqual([]);
	});
});

describe("resolveRequest", () => {
	const state: RepoState = {
		branch: "feat",
		operation: null,
		sides: { current: "main", incoming: "feat" },
		upstream: null,
		publishRemote: null,
		defaultBranch: "main",
		base: null,
		fetchedAt: null,
		task: null,
	};

	it("names the sides, lists the conflicted files and forbids continuing", () => {
		expect(conflictText("deletedByCurrent", state.sides)).toBe(
			"deleted in main",
		);
		const request = resolveRequest(state, [
			{
				path: "a.ts",
				staged: null,
				unstaged: "unmerged",
				conflict: "bothModified",
			},
			{ path: "b.ts", staged: "modified", unstaged: null },
		]);
		expect(request).toContain("- a.ts: both changed");
		expect(request).not.toContain("b.ts");
		expect(request).toContain("Do not stage files, commit, continue or abort");
	});
});
