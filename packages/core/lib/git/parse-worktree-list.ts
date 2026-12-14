// One checkout of a repository as `git worktree list --porcelain` gives it:
// its folder, the branch checked out there (null when detached), whether
// it is the bare repository itself, and whether git would prune it because
// its folder is gone.
export type GitWorktree = {
	path: string;
	branch: string | null;
	bare: boolean;
	prunable: boolean;
};

// Each entry is a `worktree <path>` line, then attribute lines, and a blank
// line ends it. The first entry is the main worktree.
export const parseWorktreeList = (output: string): GitWorktree[] =>
	output.split("\n\n").flatMap((entry) => {
		const lines = entry.split("\n");
		const path = lines[0]?.match(/^worktree (.+)$/)?.[1];
		if (path === undefined) return [];
		const ref = lines
			.find((line) => line.startsWith("branch "))
			?.slice("branch ".length);
		return [
			{
				path,
				branch: ref?.replace(/^refs\/heads\//, "") ?? null,
				bare: lines.includes("bare"),
				prunable: lines.some(
					(line) => line === "prunable" || line.startsWith("prunable "),
				),
			},
		];
	});
