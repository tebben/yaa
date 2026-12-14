import { describe, expect, it } from "vitest";
import { refNotice } from "../ref-notice.ts";

const worktree = { branch: "feature", path: "/work/feature" };

describe("refNotice", () => {
	it("says nothing of a worktree yaa listed or made that needs no word", () => {
		expect(refNotice({ worktree, how: "listed" })).toBeUndefined();
		expect(refNotice({ worktree, how: "created" })).toBeUndefined();
	});

	it("says where a worktree made outside yaa was added, and what core noted", () => {
		expect(refNotice({ worktree, how: "adopted" })).toBe(
			"Added the worktree at /work/feature, where feature is checked out",
		);
		expect(
			refNotice({ worktree, how: "adopted", note: "feature is behind" }),
		).toBe(
			"Added the worktree at /work/feature, where feature is checked out. feature is behind",
		);
		expect(refNotice({ worktree, how: "created", note: "kept" })).toBe("kept");
	});
});
