import type { GitFiles, IgnoredFiles } from "@yaa/contracts/worktree-files";

const SUBMODULE = "160000 ";

export const splitNul = (output: string): string[] =>
	output.split("\0").filter((path) => path !== "");

// Reads `git ls-files -z --stage`, `git ls-files -z --others` and the same
// with `--directory`. A conflict lists a path once per side; a submodule is a
// folder, and so is a repository inside the worktree, which the second lists
// with a `/`. The third lists an untracked folder as itself, with a `/`, and
// git lists no file for one that holds none, such as a folder just made.
export const parseFiles = (
	tracked: string,
	others: string,
	directories: string,
): GitFiles => {
	const files = new Set<string>();
	const folders = new Set<string>();
	for (const entry of splitNul(tracked)) {
		const path = entry.slice(entry.indexOf("\t") + 1);
		(entry.startsWith(SUBMODULE) ? folders : files).add(path);
	}
	// The folders that hold an untracked file.
	const holding = new Set<string>();
	for (const path of splitNul(others)) {
		if (path.endsWith("/")) folders.add(path.slice(0, -1));
		else {
			files.add(path);
			for (let at = path.indexOf("/"); at > 0; at = path.indexOf("/", at + 1)) {
				holding.add(path.slice(0, at));
			}
		}
	}
	for (const entry of splitNul(directories)) {
		const path = entry.slice(0, -1);
		if (entry.endsWith("/") && !holding.has(path)) folders.add(path);
	}
	return { files: [...files], folders: [...folders] };
};

const depth = (path: string) => path.split("/").length;

// Reads `git ls-files -z --others --ignored`, which lists a repository inside
// an ignored folder with a `/`. Of more than `limit` files the ones nearest
// the top stay, so a large dependency folder crowds out none of the
// checkout's own.
export const parseIgnoredFiles = (
	output: string,
	limit: number,
): IgnoredFiles => {
	const paths = splitNul(output).filter((path) => !path.endsWith("/"));
	paths.sort((a, b) => depth(a) - depth(b));
	return { paths: paths.slice(0, limit), truncated: paths.length > limit };
};
