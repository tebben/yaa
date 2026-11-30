import type { CommitFile } from "@yaa/contracts/git";
import type { EditorTarget } from "@yaa/contracts/worktree-files";

// The editor's diff of what a commit or stash did to a file.
export const commitTarget = ({
	path,
	originalPath,
	commit,
	parent,
}: CommitFile): EditorTarget => ({
	kind: "commit",
	path,
	...(originalPath === undefined ? {} : { originalPath }),
	commit,
	parent,
});
