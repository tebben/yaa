import type { RepoState } from "@yaa/contracts/git";
import { describe, expect, it } from "vitest";
import { FETCH_EVERY_MS, fetchDue, syncStep, updateChoices } from "../sync.ts";

const state: RepoState = {
	branch: "feat",
	operation: null,
	sides: { current: "main", incoming: "feat" },
	upstream: { name: "origin/feat", ahead: 0, behind: 0, rewritten: false },
	publishRemote: "origin",
	defaultBranch: "main",
	base: { name: "main", behind: 1 },
	fetchedAt: null,
	task: null,
};
const upstream = (ahead: number, behind: number, rewritten = false) => ({
	...state,
	upstream: { name: "origin/feat", ahead, behind, rewritten },
});

describe("syncStep", () => {
	it("publishes, pushes or pulls by where the branch stands", () => {
		expect(syncStep({ ...state, upstream: null })?.kind).toBe("publish");
		expect(syncStep(upstream(0, 0))).toBeUndefined();
		expect(syncStep(upstream(2, 0))?.kind).toBe("push");
		expect(syncStep(upstream(0, 3))?.runs).toEqual([
			{ kind: "pull", method: "fastForward" },
		]);
		expect(syncStep(upstream(2, 1))?.runs).toEqual([
			{ kind: "pull", method: "rebase" },
			{ kind: "push", force: false },
		]);
	});

	it("force pushes only over commits the branch had, never the default one", () => {
		expect(syncStep(upstream(5, 2, true))?.runs).toEqual([
			{ kind: "push", force: true },
		]);
		const main = upstream(5, 2, true);
		expect(
			syncStep({
				...main,
				upstream: { ...main.upstream, name: "origin/main" },
			})?.kind,
		).toBe("pullAndPush");
	});

	it("offers nothing while git is stopped, detached or without a remote", () => {
		const rebase = {
			kind: "rebase" as const,
			step: 1,
			total: 2,
			commit: null,
			subject: null,
		};
		expect(syncStep({ ...upstream(1, 0), operation: rebase })).toBeUndefined();
		expect(syncStep({ ...state, branch: null })).toBeUndefined();
		expect(
			syncStep({ ...state, upstream: null, publishRemote: null }),
		).toBeUndefined();
	});
});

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
