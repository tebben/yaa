import type { GitChange } from "@yaa/contracts/worktree-files";
import { describe, expect, it } from "vitest";
import { committedTarget, uncommittedTarget } from "../review-target.ts";

const change = (staged: GitChange["staged"], unstaged: GitChange["staged"]) => [
	{ path: "a.ts", staged, unstaged },
];

describe("uncommittedTarget", () => {
	it("opens what is not staged, else what is, and conflicts to merge", () => {
		expect(uncommittedTarget("a.ts", change("modified", "modified"))).toEqual({
			kind: "diff",
			path: "a.ts",
			section: "unstaged",
		});
		expect(uncommittedTarget("a.ts", change("added", null))).toMatchObject({
			section: "staged",
		});
		expect(uncommittedTarget("a.ts", change(null, "unmerged"))).toMatchObject({
			kind: "merge",
		});
		expect(uncommittedTarget("b.ts", change(null, "modified"))).toBeUndefined();
	});
});

describe("committedTarget", () => {
	it("opens the latest commit's diff, or the file no commit knows", () => {
		const last = { commit: "abcd", parent: null };
		expect(committedTarget("a.ts", last)).toEqual({
			kind: "commit",
			path: "a.ts",
			...last,
		});
		expect(committedTarget("a.ts", null)).toEqual({
			kind: "file",
			path: "a.ts",
		});
	});
});
