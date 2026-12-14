import type {
	GitRun,
	GitRunResult,
	GitStash,
	RepoState,
} from "@yaa/contracts/git";
import type { BranchStatus } from "@yaa/contracts/projects";
import type {
	BranchChanges,
	GitFiles,
	IgnoredFiles,
	LastChange,
} from "@yaa/contracts/worktree-files";
import { createActions, type RunContext } from "./actions.ts";
import { createHistory, type History } from "./history.ts";
import { createNetworkTasks } from "./network-tasks.ts";
import { readOperation } from "./operation.ts";
import { parseBranchChanges } from "./parse-branch-changes.ts";
import { parseBranches } from "./parse-branches.ts";
import { parseFiles, parseIgnoredFiles, splitNul } from "./parse-files.ts";
import { parseStatus } from "./parse-status.ts";
import { type GitWorktree, parseWorktreeList } from "./parse-worktree-list.ts";
import { createRefs, found } from "./refs.ts";
import { createRepoState } from "./repo-state.ts";
import { createRepository } from "./repository.ts";
import { type MachineAt, type RunGit, runGitOn } from "./run-git.ts";
import { type RunNetworkGit, runNetworkGitOn } from "./run-network-git.ts";
import { createStashes } from "./stashes.ts";
import {
	createWorktreeChanges,
	type WorktreeChanges,
} from "./worktree-changes.ts";

// Core's git service (docs/spec/02-worktrees.md,
// docs/spec/06-git-review-pr.md).
export type GitService = WorktreeChanges &
	History & {
		// Touches the repository's shared state (worktree add and remove, fetch,
		// gc, branch delete, ref updates): queued under `repo`, the project's
		// main checkout, which every worktree of the project passes.
		shared(repo: string, args: readonly string[]): Promise<string>;
		// Talks to a remote for core's own work, such as fetching a request's
		// branch: queued with the repository's fetches and pushes, never
		// behind them on its shared state.
		remote(dir: string, args: readonly string[]): Promise<void>;
		// The folder of the main checkout of the repository holding `dir`.
		mainCheckout(dir: string): Promise<string>;
		// Every checkout git has of the repository holding `dir`, the main one
		// first, wherever its folder is.
		worktrees(dir: string): Promise<GitWorktree[]>;
		// The branch origin's HEAD points at; without one, the branch checked
		// out in `repo`.
		defaultBranch(repo: string): Promise<string>;
		// The branch checked out in the checkout; rejects when it is on none.
		currentBranch(dir: string): Promise<string>;
		status(dir: string): Promise<BranchStatus>;
		// Where the checkout stands against its upstream and the default
		// branch, and what git or core is in the middle of in it.
		state(dir: string, defaultBranch: string): Promise<RepoState>;
		// Fetches, pushes, merges and the other things a view has core do.
		perform(
			dir: string,
			action: GitRun,
			context: RunContext,
		): Promise<GitRunResult>;
		// Ends the checkout's fetch or push.
		cancel(dir: string): void;
		// Ends every fetch and push, for when core exits.
		shutdown(): void;
		stashes(dir: string): Promise<GitStash[]>;
		// The subjects of the latest commits, newest first.
		subjects(dir: string, count: number): Promise<string[]>;
		// The subjects of the commits the checkout's branch holds that `target`
		// lacks, oldest first. Compared with the target's remote copy when there
		// is one; rejects when neither exists.
		branchSubjects(dir: string, target: string): Promise<string[]>;
		// What the checkout's branch holds that `target` lacks: the subjects of
		// its commits, oldest first, and the diff from where it left `target`.
		// Compared with the target's remote copy when there is one; rejects when
		// neither exists.
		branchWork(
			dir: string,
			target: string,
		): Promise<{ subjects: string[]; patch: string }>;
		// What the checkout changed since it left `target`, uncommitted changes
		// included: against the target's remote copy when there is one. No base
		// while the checkout is on the target, or the target is not there.
		branchChanges(dir: string, target: string): Promise<BranchChanges>;
		// Tracked and untracked files, ignored ones left out.
		files(dir: string): Promise<GitFiles>;
		// The ignored files and folders; a folder ends with `/` and stands for
		// everything in it.
		ignored(dir: string): Promise<string[]>;
		// Every ignored file, one by one.
		ignoredFiles(dir: string): Promise<IgnoredFiles>;
		lastChange(dir: string, path: string): Promise<LastChange>;
		// The folder holding the checkout's own index and HEAD, and the one
		// holding the refs all the repository's checkouts share.
		gitDirs(dir: string): Promise<{ own: string; common: string }>;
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
		// The URL configured for `remote` (default `origin`), or undefined.
		remoteUrl(dir: string, remote?: string): Promise<string | undefined>;
		// The commit a revision names; undefined when it names none here.
		commitOf(dir: string, revision: string): Promise<string | undefined>;
		// The subjects of the commits after `commit` up to HEAD, oldest first.
		subjectsSince(dir: string, commit: string): Promise<string[]>;
		// The unified diff from one commit to another, as a review of a change
		// request shows it: from where `to` left `from`.
		diffBetween(dir: string, from: string, to: string): Promise<string>;
		changedSince(dir: string, commit: string): Promise<string[]>;
	};

// How many ignored files are listed: enough for Go to file, and few enough to
// send and rank as one types.
const IGNORED_LIMIT = 100_000;

export type GitServiceOptions = {
	// Where each repository is.
	machineAt: MachineAt;
	run?: RunGit;
	network?: RunNetworkGit;
};

export const createGitService = ({
	machineAt,
	run = runGitOn(machineAt),
	network = runNetworkGitOn(machineAt),
}: GitServiceOptions): GitService => {
	const repository = createRepository(machineAt, run);
	const { queue, mainCheckout, unborn } = repository;
	const refs = createRefs(repository);
	const changes = createWorktreeChanges(repository);
	const tasks = createNetworkTasks(repository, network);
	const stashes = createStashes(repository);
	const checkoutState = createRepoState(repository, refs);
	const symbolicRef = (dir: string, ref: string) =>
		run(dir, ["symbolic-ref", "--quiet", "--short", ref]).then((out) =>
			out.trim(),
		);
	const gitDirs = async (dir: string) => {
		const [own = "", common = ""] = (
			await run(dir, [
				"rev-parse",
				"--path-format=absolute",
				"--git-dir",
				"--git-common-dir",
			])
		)
			.trim()
			.split("\n");
		return { own, common };
	};

	const targetBase = async (dir: string, target: string) => {
		const remote = await refs.publishRemote(dir, await refs.currentBranch(dir));
		if (
			remote !== undefined &&
			(await refs.exists(dir, `${remote}/${target}`))
		) {
			return `${remote}/${target}`;
		}
		if (remote !== "origin" && (await refs.exists(dir, `origin/${target}`))) {
			return `origin/${target}`;
		}
		return target;
	};

	return {
		...changes,
		...createHistory(repository, refs),
		shared: (repo, args) => queue.run(repo, () => run(repo, args)),
		remote: tasks.background,
		mainCheckout,
		worktrees: async (dir) =>
			parseWorktreeList(await run(dir, ["worktree", "list", "--porcelain"])),
		currentBranch: (dir) => symbolicRef(dir, "HEAD"),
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
		// that reads it after a change does not cause the next one. Untracked
		// files count one by one, as the git panel lists them, not as one
		// entry per new folder.
		async status(dir) {
			const [output, stopped] = await Promise.all([
				run(dir, [
					"--no-optional-locks",
					"status",
					"--porcelain=v2",
					"--branch",
					"--untracked-files=all",
				]),
				gitDirs(dir).then(({ own }) => readOperation(repository, dir, own)),
			]);
			return {
				...parseStatus(output),
				operation: stopped?.operation ?? null,
			};
		},
		state: async (dir, defaultBranch) => ({
			...(await checkoutState(dir, defaultBranch)),
			task: tasks.current(dir),
		}),
		perform: createActions({
			repository,
			refs,
			tasks,
			stashes,
			changes: changes.changes,
		}),
		cancel: tasks.cancel,
		shutdown: tasks.shutdown,
		stashes: stashes.list,
		subjects: async (dir, count) =>
			(await unborn(dir))
				? []
				: (await run(dir, ["log", `--max-count=${count}`, "--format=%s"]))
						.split("\n")
						.filter(Boolean),
		async branchSubjects(dir, target) {
			const base = await targetBase(dir, target);
			if (!(await refs.exists(dir, base))) {
				throw new Error(`The branch ${target} does not exist`);
			}
			const subjects = await run(dir, [
				"log",
				"--reverse",
				"--format=%s",
				`${base}..HEAD`,
			]);
			return subjects.split("\n").filter(Boolean);
		},
		async branchWork(dir, target) {
			const base = await targetBase(dir, target);
			if (!(await refs.exists(dir, base))) {
				throw new Error(`The branch ${target} does not exist`);
			}
			const [subjects, patch] = await Promise.all([
				run(dir, ["log", "--reverse", "--format=%s", `${base}..HEAD`]),
				run(dir, ["diff", "--no-ext-diff", "--no-color", `${base}...HEAD`]),
			]);
			return {
				subjects: subjects.split("\n").filter(Boolean),
				patch,
			};
		},
		commitOf: (dir, revision) =>
			found(
				run(dir, ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`]),
			),
		subjectsSince: async (dir, commit) =>
			(await run(dir, ["log", "--reverse", "--format=%s", `${commit}..HEAD`]))
				.split("\n")
				.filter((line) => line !== ""),
		diffBetween: (dir, from, to) =>
			run(dir, [
				"diff",
				"--no-ext-diff",
				"--no-color",
				"-M",
				`${from}...${to}`,
			]),
		async changedSince(dir, commit) {
			const [tracked, others] = await Promise.all([
				run(dir, [
					"diff",
					"--no-ext-diff",
					"--no-color",
					"--name-only",
					commit,
				]),
				run(dir, ["ls-files", "--others", "--exclude-standard"]),
			]);
			return [
				...new Set(
					`${tracked}\n${others}`
						.split("\n")
						.map((line) => line.trim())
						.filter((line) => line !== ""),
				),
			];
		},
		async branchChanges(dir, target) {
			const none = { base: null, files: [] };
			if ((await refs.currentBranch(dir)) === target) return none;
			const ref = await targetBase(dir, target);
			const commit = await found(run(dir, ["merge-base", "HEAD", ref]));
			if (commit === undefined) return none;
			const diff = ["diff", "--no-ext-diff", "--no-color", "-z", "-M"];
			const [nameStatus, numstat, others] = await Promise.all([
				run(dir, [...diff, "--name-status", commit]),
				run(dir, [...diff, "--numstat", commit]),
				run(dir, ["ls-files", "-z", "--others", "--exclude-standard"]),
			]);
			return {
				base: { target, ref, commit },
				files: [
					...parseBranchChanges(nameStatus, numstat),
					...splitNul(others).map((path) => ({
						path,
						kind: "untracked" as const,
						added: null,
						removed: null,
					})),
				],
			};
		},
		async files(dir) {
			const others = ["ls-files", "-z", "--others", "--exclude-standard"];
			const [tracked, untracked, directories] = await Promise.all([
				run(dir, ["ls-files", "-z", "--stage"]),
				run(dir, others),
				run(dir, [...others, "--directory"]),
			]);
			return parseFiles(tracked, untracked, directories);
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
		ignoredFiles: async (dir) =>
			parseIgnoredFiles(
				await run(dir, [
					"ls-files",
					"-z",
					"--others",
					"--ignored",
					"--exclude-standard",
				]),
				IGNORED_LIMIT,
			),
		async lastChange(dir, path) {
			if (await unborn(dir)) return null;
			const out = await run(dir, [
				"log",
				"--max-count=1",
				"--format=%H %P",
				"--",
				`:(literal)${path}`,
			]);
			const [commit, parent] = out.trim().split(" ");
			return commit ? { commit, parent: parent ?? null } : null;
		},
		gitDirs,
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
		remoteUrl: (dir, remote = "origin") =>
			found(run(dir, ["remote", "get-url", remote])),
	};
};
