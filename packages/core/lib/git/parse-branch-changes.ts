import type { BranchChange } from "@yaa/contracts/worktree-files";
import { changeKinds } from "./parse-changes.ts";

type Counts = { added: number | null; removed: number | null };

// Reads `git diff -z --numstat -M`: `added TAB removed TAB path NUL`, or for
// a rename `added TAB removed TAB NUL from NUL to NUL`; `-` counts a binary
// file's lines.
const parseNumstat = (output: string): Map<string, Counts> => {
	const counts = new Map<string, Counts>();
	const entries = output.split("\0");
	const count = (value: string | undefined) =>
		value === undefined || value === "-" ? null : Number(value);
	for (let at = 0; at < entries.length; at += 1) {
		const [added, removed, path] = (entries[at] ?? "").split("\t");
		if (removed === undefined) continue;
		// A rename names the path it went to second.
		let to = path;
		if (path === "") {
			at += 2;
			to = entries[at];
		}
		if (to !== undefined) {
			counts.set(to, { added: count(added), removed: count(removed) });
		}
	}
	return counts;
};

// Reads `git diff -z --name-status -M` and `--numstat` of the same diff into
// the files a branch changed since its base.
export const parseBranchChanges = (
	nameStatus: string,
	numstat: string,
): BranchChange[] => {
	const counts = parseNumstat(numstat);
	const files: BranchChange[] = [];
	const entries = nameStatus.split("\0");
	for (let at = 0; at < entries.length; at += 1) {
		const code = entries[at] ?? "";
		const kind = changeKinds[code.charAt(0)];
		if (kind === undefined || kind === "untracked" || kind === "unmerged") {
			continue;
		}
		const moved = kind === "renamed" || kind === "copied";
		const originalPath = moved ? entries[++at] : undefined;
		const path = entries[++at];
		if (path === undefined) continue;
		files.push({
			path,
			...(originalPath === undefined ? {} : { originalPath }),
			kind,
			...(counts.get(path) ?? { added: null, removed: null }),
		});
	}
	return files;
};
