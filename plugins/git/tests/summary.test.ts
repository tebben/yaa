import type { RepoState } from "@yaa/contracts/git";
import { describe, expect, it } from "vitest";
import { gitSummary } from "../sync.ts";

const state = (ahead: number, behind: number): RepoState => ({
	branch: "feat",
	operation: null,
	sides: { current: "main", incoming: "feat" },
	upstream: { name: "origin/feat", ahead, behind, rewritten: false },
	publishRemote: "origin",
	defaultBranch: "main",
	base: { name: "main", behind: 0, ahead: 3 },
	fetchedAt: null,
	task: null,
});

describe("gitSummary", () => {
	it("counts the changes and names only the commits there are to sync", () => {
		expect(gitSummary(undefined, state(1, 0))).toBeUndefined();
		expect(gitSummary(0, state(0, 0))).toBe("No changes");
		expect(gitSummary(1, undefined)).toBe("1 change");
		expect(gitSummary(42, state(1, 0))).toBe("42 changes · ↑1");
		expect(gitSummary(3, state(2, 5))).toBe("3 changes · ↑2 · ↓5");
	});
});
