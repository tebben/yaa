// Which diff shows what happened to a file the agent changed.
import type {
	EditorTarget,
	GitChange,
	LastChange,
} from "@yaa/contracts/worktree-files";

// The diff of the file's uncommitted changes: what is not staged before what
// is, and the merge view for a conflict. Undefined when it has none.
export const uncommittedTarget = (
	path: string,
	changes: readonly GitChange[],
): EditorTarget | undefined => {
	const change = changes.find((candidate) => candidate.path === path);
	if (change === undefined) return undefined;
	if (change.unstaged === "unmerged") return { kind: "merge", path };
	const section = change.unstaged === null ? "staged" : "unstaged";
	return { kind: "diff", path, section };
};

// For a file without uncommitted changes: what the latest commit did to it,
// or the file itself when no commit knows it, such as an ignored one.
export const committedTarget = (
	path: string,
	last: LastChange,
): EditorTarget =>
	last === null ? { kind: "file", path } : { kind: "commit", path, ...last };
