import type { BranchStatus } from "@yaa/contracts/projects";

const DOING = {
	rebase: "Rebasing",
	merge: "Merging",
	cherryPick: "Cherry-picking",
	revert: "Reverting",
} as const;

// What git is stopped in the middle of, as the footer says it.
export const stoppedText = ({ operation, conflicts }: BranchStatus) => {
	const doing =
		operation === null
			? undefined
			: operation.step === null || operation.total === null
				? DOING[operation.kind]
				: `${DOING[operation.kind]} ${operation.step}/${operation.total}`;
	const waiting =
		conflicts === 0
			? undefined
			: `${conflicts} ${conflicts === 1 ? "conflict" : "conflicts"}`;
	return [doing, waiting].filter(Boolean).join(" · ");
};
