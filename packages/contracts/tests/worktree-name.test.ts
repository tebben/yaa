import { describe, expect, it } from "vitest";
import { branchName, readBranchNaming } from "../worktree-name.ts";

describe("branchName", () => {
	it("accepts a typed branch name verbatim and turns / into - for the folder", () => {
		expect(branchName("  feat/157-left_menu.v2  ")).toEqual({
			branch: "feat/157-left_menu.v2",
			folder: "feat-157-left_menu.v2",
		});
	});

	it("rejects empty, spaced or invalid git branch names", () => {
		expect(branchName("   ")).toEqual({ problem: "Type a branch name" });
		for (const bad of [
			"has space",
			"feat..bar",
			"feat//bar",
			"feat/.bar",
			"feat.lock",
			"feat.lock/bar",
			"feat/",
			"/feat",
			"-feat",
			"HEAD",
		]) {
			expect(branchName(bad)).toEqual({
				problem: expect.stringContaining("not a branch name"),
			});
		}
	});
});

describe("readBranchNaming", () => {
	it("is off unless the project turns it on", () => {
		expect(readBranchNaming({})).toEqual({ auto: false });
		expect(readBranchNaming({ "branchName.auto": true })).toEqual({
			auto: true,
		});
	});
});
