import type { BranchStatus } from "@yaa/contracts/projects";
import type { GitFiles } from "@yaa/contracts/worktree-files";
import { parseBranches } from "./parse-branches.ts";
import { parseFiles, splitNul } from "./parse-files.ts";
import { parseStatus } from "./parse-status.ts";
import { createRepository } from "./repository.ts";
import { type RunGit, runGit } from "./run-git.ts";
import {
	createWorktreeChanges,
	type WorktreeChanges,
} from "./worktree-changes.ts";

// Core's git service (docs/spec/02-worktrees.md).
export type GitService = WorktreeChanges & {
	// Touches the repository's shared state (worktree add and remove, fetch,
	// gc, branch delete, ref updates): queued under `repo`, the project's
	// main checkout, which every worktree of the project passes.
	shared(repo: string, args: readonly string[]): Promise<string>;
	// The folder of the main checkout of the repository holding `dir`.
	mainCheckout(dir: string): Promise<string>;
	// The branch origin's HEAD points at; without one, the branch checked
	// out in `repo`.
	defaultBranch(repo: string): Promise<string>;
	status(dir: string): Promise<BranchStatus>;
	// The subjects of the latest commits, newest first.
	subjects(dir: string, count: number): Promise<string[]>;
	// Tracked and untracked files, ignored ones left out.
	files(dir: string): Promise<GitFiles>;
	// The ignored files and folders; a folder ends with `/` and stands for
	// everything in it.
	ignored(dir: string): Promise<string[]>;
	// The folder holding the checkout's own index and HEAD.
	gitDir(dir: string): Promise<string>;
	branches(repo: string): Promise<{ local: string[]; remote: string[] }>;
	// The files in `dir` that git does not track, ignored ones included, and
	// that match one of the glob patterns, relative to `dir`. A repository
	// inside it is listed as its folder.
	untracked(dir: string, patterns: readonly string[]): Promise<string[]>;
	// How many commits of `branch` are neither on `base` nor on a remote.
	unpushed(repo: string, branch: string, base: string): Promise<number>;
	// The remote and the branch there that `branch` tracks, if any.
	upstream(
		repo: string,
		branch: string,
	): Promise<{ remote: string; branch: string } | undefined>;
};

export const createGitService = (run: RunGit = runGit): GitService => {
	const repository = createRepository(run);
	const { queue, mainCheckout, unborn } = repository;
	const symbolicRef = (dir: string, ref: string) =>
		run(dir, ["symbolic-ref", "--quiet", "--short", ref]).then((out) =>
			out.trim(),
		);

	return {
		...createWorktreeChanges(repository),
		shared: (repo, args) => queue.run(repo, () => run(repo, args)),
		mainCheckout,
		async defaultBranch(repo) {
			const remoteHead = await symbolicRef(
				repo,
				"refs/remotes/origin/HEAD",
			).catch(() => undefined);
			if (remoteHead !== undefined) return remoteHead.replace(/^origin\//, "");
			return symbolicRef(repo, "HEAD").catch(() => {
				throw new Error(
					"The checkout is on no branch and has no origin to name the default branch",
				);
			});
		},
		// Without optional locks, status leaves the index alone, so a watcher
		// that reads it after a change does not cause the next one.
		status: async (dir) =>
			parseStatus(
				await run(dir, [
					"--no-optional-locks",
					"status",
					"--porcelain=v2",
					"--branch",
				]),
			),
		subjects: async (dir, count) =>
			(await unborn(dir))
				? []
				: (await run(dir, ["log", `--max-count=${count}`, "--format=%s"]))
						.split("\n")
						.filter(Boolean),
		async files(dir) {
			const [tracked, others] = await Promise.all([
				run(dir, ["ls-files", "-z", "--stage"]),
				run(dir, ["ls-files", "-z", "--others", "--exclude-standard"]),
			]);
			return parseFiles(tracked, others);
		},
		ignored: async (dir) =>
			splitNul(
				await run(dir, [
					"ls-files",
					"-z",
					"--others",
					"--ignored",
					"--exclude-standard",
					"--directory",
				]),
			),
		gitDir: async (dir) =>
			(await run(dir, ["rev-parse", "--absolute-git-dir"])).trim(),
		branches: async (repo) =>
			parseBranches(
				await run(repo, [
					"for-each-ref",
					"--format=%(refname)",
					"refs/heads",
					"refs/remotes",
				]),
			),
		async untracked(dir, patterns) {
			// Without a pattern, git would list every untracked file.
			if (patterns.length === 0) return [];
			const out = await run(dir, [
				"ls-files",
				"-z",
				"--others",
				"--",
				...patterns.map((pattern) => `:(glob)${pattern}`),
			]);
			return splitNul(out);
		},
		unpushed: async (repo, branch, base) =>
			Number(
				(
					await run(repo, [
						"rev-list",
						"--count",
						`refs/heads/${branch}`,
						"--not",
						`refs/heads/${base}`,
						"--remotes",
					])
				).trim(),
			),
		async upstream(repo, branch) {
			const [remote = "", ref = ""] = (
				await run(repo, [
					"for-each-ref",
					"--format=%(upstream:remotename)%00%(upstream:remoteref)",
					`refs/heads/${branch}`,
				])
			)
				.trim()
				.split("\0");
			return remote === "" || !ref.startsWith("refs/heads/")
				? undefined
				: { remote, branch: ref.slice(11) };
		},
	};
};
