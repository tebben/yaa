// How the panel offers to take the default branch in.
import type { RepoState, UpdateMethod } from "@yaa/contracts/git";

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
