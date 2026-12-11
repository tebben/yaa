// What each demo worktree is left holding. A feature that needs something to
// try it on gets a change here, or a worktree of its own.
import { appendFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { IssueRef } from "@yaa/contracts/issue-tracker";
import { commit, edit, git } from "./git.ts";
import { greeting } from "./greeting.ts";
import { pixel } from "./repository.ts";

export type Scenario = {
	// The branch, and the worktree's name.
	name: string;
	// Put away, under the left menu's Archived row.
	archived?: boolean;
	// Deleted after recording usage, kept in removed_worktrees for the overview.
	removed?: boolean;
	// The fake connector's issue the worktree was started from.
	issue?: IssueRef;
	prepare(dir: string): Promise<void>;
};

// A pushed branch with commits still to push, behind main, with staged,
// unstaged and untracked changes and a stash.
const search: Scenario = {
	name: "search",
	issue: {
		tracker: "fake-connector",
		key: "DEMO-1",
		title: "Support case-insensitive search",
		url: "https://demo.local/demo/parser-playground/issues/1",
	},
	async prepare(dir) {
		await edit(
			dir,
			"src/lib/greet.ts",
			greeting("Hello"),
			greeting("Hi there"),
		);
		commit(dir, "feat: a friendlier greeting", 5);
		git(dir, ["push", "--quiet", "-u", "origin", "search"]);
		await writeFile(
			join(dir, "src", "lib", "search.ts"),
			"export const search = (lines: string[], text: string) =>\n\tlines.filter((line) => line.includes(text));\n",
		);
		commit(dir, "feat: search the lines", 3);
		await edit(
			dir,
			"src/lib/search.ts",
			"line.includes(text)",
			"line.toLowerCase().includes(text.toLowerCase())",
		);
		commit(dir, "fix: search without regard to case", 0.1);

		await appendFile(join(dir, "config.toml"), "fuzzy = true\n");
		git(dir, ["stash", "push", "--quiet", "-m", "try fuzzy search"]);

		await edit(dir, "src/App.svelte", '$state("world")', '$state("yaa")');
		git(dir, ["add", "src/App.svelte"]);
		await edit(dir, "src/lib/Counter.svelte", "count += 1", "count += 2");
		await edit(dir, "README.md", "- [ ] Break something", "- [x] Search");
		await writeFile(join(dir, "todo.md"), "# Todo\n\n- rank the matches\n");
	},
};

// A branch that was never pushed, and nothing uncommitted.
const theme: Scenario = {
	name: "theme",
	async prepare(dir) {
		await edit(dir, "src/styles.css", "rebeccapurple", "teal");
		commit(dir, "style: a teal accent", 1);
		await edit(dir, "src/styles.css", "0.75rem", "1rem");
		commit(dir, "style: wider gaps", 0.5);
	},
};

// Stopped in a merge of the remote's main: a file both changed, one deleted
// on this side, and a binary one.
const conflicts: Scenario = {
	name: "conflicts",
	async prepare(dir) {
		await edit(dir, "src/lib/greet.ts", greeting("Hello"), greeting("Howdy"));
		await rm(join(dir, "notes.txt"));
		await pixel(dir, "blue");
		commit(dir, "feat: a western greeting, without the notes", 1.5);
		try {
			git(dir, [
				"-c",
				"merge.conflictStyle=zdiff3",
				"merge",
				"--quiet",
				"origin/main",
			]);
		} catch {
			// Stopping on the conflicts is what the worktree is for.
			if (git(dir, ["ls-files", "--unmerged"]) !== "") return;
		}
		throw new Error("The demo's merge no longer conflicts");
	},
};

const experiment: Scenario = {
	name: "experiment",
	archived: true,
	async prepare(dir) {
		await writeFile(join(dir, "experiment.md"), "# An old experiment\n");
		commit(dir, "chore: try something", 6);
	},
};

const oldExport: Scenario = {
	name: "old-export",
	removed: true,
	async prepare(dir) {
		await writeFile(join(dir, "export.md"), "# Retired export\n");
		commit(dir, "chore: prototype export", 8);
	},
};

export const scenarios: readonly Scenario[] = [
	search,
	theme,
	conflicts,
	experiment,
	oldExport,
];
