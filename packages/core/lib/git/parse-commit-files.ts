import type { CommitFile } from "@yaa/contracts/git";
import type { GitChangeKind } from "@yaa/contracts/worktree-files";
import { changeKinds } from "./parse-changes.ts";

export type ChangedFile = Omit<CommitFile, "commit" | "parent">;

// Reads `git diff-tree -r -z -M --no-commit-id --raw --numstat`: first a
// `:modes hashes X` entry per file followed by its path, or by its old and
// new path for a rename or copy, then `added removed path` per file, with the
// paths apart after an empty one for a rename.
export const parseCommitFiles = (output: string): ChangedFile[] => {
	const entries = output.split("\0");
	const files = new Map<string, ChangedFile>();
	for (let at = 0; at < entries.length; at += 1) {
		const entry = entries[at] ?? "";
		if (entry.startsWith(":")) {
			const code = entry.split(" ").at(-1)?.charAt(0) ?? "";
			const status: GitChangeKind = changeKinds[code] ?? "modified";
			const first = entries[++at] ?? "";
			const moved = code === "R" || code === "C";
			const path = moved ? (entries[++at] ?? "") : first;
			files.set(path, {
				path,
				...(moved ? { originalPath: first } : {}),
				status,
				added: null,
				removed: null,
			});
			continue;
		}
		const counts = /^(\d+|-)\t(\d+|-)\t([\s\S]*)$/.exec(entry);
		if (counts === null) continue;
		const [, added = "-", removed = "-", named = ""] = counts;
		let path = named;
		if (named === "") {
			at += 2;
			path = entries[at] ?? "";
		}
		const file = files.get(path);
		if (file === undefined || added === "-") continue;
		file.added = Number(added);
		file.removed = Number(removed);
	}
	return [...files.values()];
};
