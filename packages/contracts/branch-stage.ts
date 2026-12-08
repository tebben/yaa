// Where a worktree's branch stands on its way to the default branch, and the
// one thing to do next, which the git and pull request panels both offer
// (docs/spec/06-git-review-pr.md).
import type { GitRun, RepoState } from "./git.ts";

export type SyncStep = {
	kind: "publish" | "push" | "forcePush" | "pull" | "pullAndPush";
	label: string;
	// What the button runs, in order; a step that stops on conflicts ends it.
	runs: GitRun[];
};

const commits = (count: number) =>
	`${count} ${count === 1 ? "commit" : "commits"}`;

const push: GitRun = { kind: "push", force: false };

// The one thing to do about the upstream, if there is anything.
export const syncStep = (state: RepoState): SyncStep | undefined => {
	const { branch, upstream, publishRemote, operation, defaultBranch } = state;
	if (branch === null || operation !== null) return undefined;
	if (upstream === null) {
		return publishRemote === null
			? undefined
			: { kind: "publish", label: "Publish branch", runs: [push] };
	}
	const { ahead, behind, rewritten, name } = upstream;
	// Core refuses to force push the default branch, so its upstream's old
	// commits are pulled.
	const isDefault = name.endsWith(`/${defaultBranch}`);
	if (ahead > 0 && behind > 0) {
		return rewritten && !isDefault
			? {
					kind: "forcePush",
					label: `Force push ${commits(ahead)}`,
					runs: [{ kind: "push", force: true }],
				}
			: {
					kind: "pullAndPush",
					label: `Pull with rebase ↓${behind}, then push ↑${ahead}`,
					runs: [{ kind: "pull", method: "rebase" }, push],
				};
	}
	if (behind > 0) {
		return {
			kind: "pull",
			label: `Pull ${commits(behind)}`,
			runs: [{ kind: "pull", method: "fastForward" }],
		};
	}
	return ahead > 0
		? { kind: "push", label: `Push ${commits(ahead)}`, runs: [push] }
		: undefined;
};
