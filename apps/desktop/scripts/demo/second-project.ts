// A second, smaller demo project, so the project switcher and the counts
// across projects have something to show: one worktree ready to finish and
// one quiet.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { author, commit, git } from "./git.ts";

export const SECOND_PROJECT = "notes-api";

// Why the ready worktree is ready, as the merge watcher would record it.
export const READY = {
	branch: "export-markdown",
	reason: "#14 merged: Export notes as Markdown",
};
export const QUIET = "auth-timeout";

// Makes the checkout `notes-api` under `root`, with a short history.
export const createSecondRepository = async (root: string) => {
	const project = join(root, SECOND_PROJECT);
	await mkdir(join(project, "src"), { recursive: true });
	git(project, ["init", "--quiet", "--initial-branch=main"]);
	author(project, "Demo User", "demo@example.com");
	await writeFile(
		join(project, "README.md"),
		"# notes-api\n\nNotes over HTTP.\n",
	);
	await writeFile(
		join(project, "src", "notes.ts"),
		"export const notes = new Map<string, string>();\n",
	);
	commit(project, "feat: keep notes", 6);
	await writeFile(
		join(project, "src", "auth.ts"),
		"export const timeoutMs = 30_000;\n",
	);
	commit(project, "feat: sessions time out", 3);
	return project;
};
