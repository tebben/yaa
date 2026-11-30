// What the panel offers to do with the branch and its remote.
import type { GitRun, RepoState, UpdateMethod } from "@yaa/contracts/git";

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

export type UpdateSetting = "auto" | UpdateMethod;

export type UpdateChoice = {
	method: UpdateMethod;
	label: string;
	description: string;
};

// Both ways to take in `from`, the one to use first. On its own, a branch
// that was pushed is merged into, so no force push follows, and one that was
// not is rebased, so its history stays a line.
export const updateChoices = (
	state: RepoState,
	setting: UpdateSetting,
	from: string,
): [UpdateChoice, UpdateChoice] => {
	const pushed = state.upstream !== null;
	const into = state.branch ?? "this branch";
	const merge: UpdateChoice = {
		method: "merge",
		label: `Merge ${from} into ${into}`,
		description: "Adds a merge commit; a normal push still works",
	};
	const rebase: UpdateChoice = {
		method: "rebase",
		label: `Rebase onto ${from}`,
		description: pushed
			? "Replaces pushed commits: needs a force push"
			: "Replays your commits on top",
	};
	const first = setting === "auto" ? (pushed ? "merge" : "rebase") : setting;
	return first === "merge" ? [merge, rebase] : [rebase, merge];
};
