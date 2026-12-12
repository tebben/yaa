import type { RepoState } from "@yaa/contracts/git";

// What the git panel's header says while it is folded: the files with
// uncommitted changes, counted as the footer counts them, and the commits
// to push and pull, such as "4 changes · ↑2 · ↓1". Nothing before the
// changes are read.
export const gitSummary = (
	changes: number | undefined,
	state: RepoState | undefined,
): string | undefined => {
	if (changes === undefined) return undefined;
	const parts = [
		changes === 0
			? "No changes"
			: `${changes} ${changes === 1 ? "change" : "changes"}`,
	];
	const upstream = state?.upstream;
	if (upstream && upstream.ahead > 0) parts.push(`↑${upstream.ahead}`);
	if (upstream && upstream.behind > 0) parts.push(`↓${upstream.behind}`);
	return parts.join(" · ");
};
