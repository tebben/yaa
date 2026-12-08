import type { RepoState } from "@yaa/contracts/git";
import { describe, expect, it } from "vitest";
import { FETCH_EVERY_MS, fetchDue, updateChoices } from "../sync.ts";

const state: RepoState = {
	branch: "feat",
	operation: null,
	sides: { current: "main", incoming: "feat" },
	upstream: { name: "origin/feat", ahead: 0, behind: 0, rewritten: false },
	publishRemote: "origin",
	defaultBranch: "main",
	base: { name: "main", behind: 1, ahead: 0 },
	fetchedAt: null,
	task: null,
};

describe("updateChoices", () => {
	const first = (...args: Parameters<typeof updateChoices>) =>
		updateChoices(...args)[0].method;

	it("merges into a pushed branch and rebases one that is not, unless set", () => {
		expect(first(state, "auto", "main")).toBe("merge");
		expect(first({ ...state, upstream: null }, "auto", "main")).toBe("rebase");
		expect(first(state, "rebase", "main")).toBe("rebase");
	});
});

describe("fetchDue", () => {
	it("waits for the interval since the last fetch or try", () => {
		const now = FETCH_EVERY_MS * 3;
		expect(fetchDue(state, 0, now)).toBe(true);
		expect(fetchDue(state, now - 1, now)).toBe(false);
		expect(fetchDue({ ...state, fetchedAt: now }, 0, now)).toBe(false);
		expect(fetchDue({ ...state, publishRemote: null }, 0, now)).toBe(false);
	});
});
