import { branchStage, syncStep } from "@yaa/contracts/branch-stage";
import type { RepoState } from "@yaa/contracts/git";
import { describe, expect, it } from "vitest";
import { footAction } from "../sync.ts";

const state: RepoState = {
	branch: "feat",
	operation: null,
	sides: { current: "main", incoming: "feat" },
	upstream: { name: "origin/feat", ahead: 0, behind: 0, rewritten: false },
	publishRemote: "origin",
	defaultBranch: "main",
	base: { name: "main", behind: 0, ahead: 3 },
	fetchedAt: null,
	task: null,
};

const action = (
	repo: RepoState,
	changes: number,
	request: Parameters<typeof branchStage>[0]["request"],
) =>
	footAction({
		stage: branchStage({ state: repo, changes, request }),
		sync: syncStep(repo),
		staged: 0,
		changed: changes,
		state: repo,
		singular: "pull request",
	});

describe("footAction", () => {
	it("leads to the request's panel to create it, publishing first", () => {
		const unpublished = action({ ...state, upstream: null }, 0, null);
		expect(unpublished.kind).toBe("request");
		expect(unpublished.label).toBe("Publish and create pull request");
		expect(unpublished.hint).toBe(
			"3 commits, not published yet. The pull request panel publishes them.",
		);
		expect(action(state, 0, null).label).toBe("Create pull request");
	});

	it("pushes new work to an open request, then merges", () => {
		const ahead = {
			...state,
			upstream: { name: "origin/feat", ahead: 1, behind: 0, rewritten: false },
		};
		expect(action(ahead, 0, { number: 7, state: "open" }).label).toBe(
			"Push 1 commit",
		);
		expect(action(ahead, 2, { number: 7, state: "open" }).kind).toBe("commit");
		expect(action(state, 0, { number: 7, state: "open" }).label).toBe(
			"Merge pull request",
		);
	});

	it("offers to archive or delete a merged worktree, saying what deleting removes", () => {
		const finish = action(state, 0, { number: 7, state: "merged" });
		expect(finish.kind).toBe("finish");
		expect(finish.hint).toContain("Merged in #7");
	});

	it("commits or syncs as before without a stage", () => {
		const main = { ...state, base: null };
		expect(action(main, 1, null).kind).toBe("commit");
		expect(
			action(
				{
					...main,
					upstream: {
						name: "origin/main",
						ahead: 0,
						behind: 2,
						rewritten: false,
					},
				},
				0,
				null,
			).label,
		).toBe("Pull 2 commits");
	});
});
