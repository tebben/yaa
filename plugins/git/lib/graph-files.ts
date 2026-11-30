// The rows of the files an unfolded graph row lists.
import type { CommitFile } from "@yaa/contracts/git";
import type { GitChange } from "@yaa/contracts/worktree-files";
import { commitTarget } from "./commit-target.ts";

export const commitFileRows = (files: readonly CommitFile[]) =>
	files.map((file) => ({
		key: file.path,
		path: file.path,
		status: file.status,
		target: commitTarget(file),
		added: file.added,
		removed: file.removed,
	}));

// Each uncommitted change once per section it is in; a conflicted one opens
// in the merge view.
export const changeFileRows = (changes: readonly GitChange[]) =>
	changes.flatMap(({ path, staged, unstaged }) =>
		(
			[
				["staged", staged],
				["unstaged", unstaged],
			] as const
		).flatMap(([section, status]) =>
			status === null
				? []
				: [
						{
							key: `${section}/${path}`,
							path,
							status,
							target:
								status === "unmerged"
									? ({ kind: "merge", path } as const)
									: ({ kind: "diff", path, section } as const),
						},
					],
		),
	);
