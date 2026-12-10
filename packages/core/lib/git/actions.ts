import { hasConflictMarkers } from "@yaa/contracts/conflicts";
import type {
	GitOperationKind,
	GitRun,
	GitRunResult,
} from "@yaa/contracts/git";
import type { GitChange } from "@yaa/contracts/worktree-files";
import { createWorktreeFiles } from "../files/file-operations.ts";
import type { NetworkTasks, TaskReport } from "./network-tasks.ts";
import { readOperation } from "./operation.ts";
import type { Refs } from "./refs.ts";
import type { Repository } from "./repository.ts";
import type { Stashes } from "./stashes.ts";

export type RunContext = { defaultBranch: string; report: TaskReport };

type ActionsOptions = {
	repository: Repository;
	refs: Refs;
	tasks: NetworkTasks;
	stashes: Stashes;
	changes(dir: string): Promise<GitChange[]>;
};

// What merges write into a conflicted file: both sides and what they started
// from.
const CONFLICT_STYLE = ["-c", "merge.conflictStyle=zdiff3"];

const COMMANDS: Record<GitOperationKind, string> = {
	rebase: "rebase",
	merge: "merge",
	cherryPick: "cherry-pick",
	revert: "revert",
};

// What a view has core do with its checkout (`gitRun` in contracts).
export const createActions = ({
	repository,
	refs,
	tasks,
	stashes,
	changes,
}: ActionsOptions) => {
	const { run, exclusive } = repository;
	const { readText } = createWorktreeFiles(
		(root) => repository.machineAt(root).files,
	);

	const unmerged = async (dir: string) =>
		(await changes(dir)).filter((change) => change.unstaged === "unmerged");

	// A command that stops on conflicts fails, or for an autostash succeeds;
	// either way the conflicts are the outcome and not an error.
	const conflicting = async (dir: string, args: string[]) => {
		try {
			await run(dir, [...CONFLICT_STYLE, ...args]);
		} catch (error) {
			if ((await unmerged(dir)).length === 0) throw error;
		}
		return (await unmerged(dir)).length > 0;
	};

	const operationIn = async (dir: string) => {
		const gitDir = (await run(dir, ["rev-parse", "--absolute-git-dir"])).trim();
		return (await readOperation(repository, dir, gitDir))?.operation.kind;
	};

	// Refuses what would start on top of something unfinished.
	const settled = async (dir: string) => {
		if (
			(await operationIn(dir)) !== undefined ||
			(await unmerged(dir)).length > 0
		) {
			throw new Error("Finish or abort what git is in the middle of first");
		}
	};

	const onBranch = async (dir: string) => {
		const branch = await refs.currentBranch(dir);
		if (branch === undefined) throw new Error("The checkout is on no branch");
		return branch;
	};

	const upstreamOf = async (dir: string) => {
		const tracked = await refs.tracked(dir, await onBranch(dir));
		if (tracked === undefined) throw new Error("The branch has no upstream");
		return tracked;
	};

	const push = async (
		dir: string,
		force: boolean,
		{ defaultBranch, report }: RunContext,
	) => {
		const branch = await onBranch(dir);
		const tracked = await refs.tracked(dir, branch);
		const local = `refs/heads/${branch}`;
		let args: string[];
		if (tracked === undefined) {
			const remote = await refs.publishRemote(dir, branch);
			if (remote === undefined) {
				throw new Error("The repository has no remote to publish to");
			}
			args = ["--set-upstream", remote, `${local}:${local}`];
		} else {
			if (force && tracked.ref === `refs/heads/${defaultBranch}`) {
				throw new Error(
					`yaa does not force push the default branch, ${defaultBranch}`,
				);
			}
			args = [
				// Refused when the remote moved since it was fetched, and when
				// what was fetched was never part of the branch.
				...(force
					? [`--force-with-lease=${tracked.ref}`, "--force-if-includes"]
					: []),
				tracked.remote,
				`${local}:${tracked.ref}`,
			];
		}
		await tasks.run(dir, "push", ["push", "--progress", ...args], report);
	};

	const resolve = (
		dir: string,
		path: string,
		take: "current" | "incoming" | "file",
	) =>
		exclusive(dir, async () => {
			const change = (await unmerged(dir)).find((one) => one.path === path);
			if (change === undefined) {
				throw new Error(`${path} has no conflict any more`);
			}
			const git = (...args: string[]) =>
				run(dir, ["--literal-pathspecs", ...args]);
			if (take === "file") {
				const content = await readText(dir, path);
				if (content.kind === "text" && hasConflictMarkers(content.text)) {
					throw new Error(`${path} still has conflict markers`);
				}
				await git("add", "--all", "--", path);
				return;
			}
			const stage = take === "current" ? "2" : "3";
			const stages = await git("ls-files", "--unmerged", "-z", "--", path);
			// A side without a version of the file deleted it.
			if (!stages.split("\0").some((e) => e.includes(` ${stage}\t`))) {
				await git("rm", "--quiet", "--force", "--", path);
				return;
			}
			await git(
				"checkout",
				take === "current" ? "--ours" : "--theirs",
				"--",
				path,
			);
			await git("add", "--", path);
		});

	const proceed = (dir: string, step: "continue" | "skip" | "abort") =>
		exclusive(dir, async () => {
			const kind = await operationIn(dir);
			if (kind === undefined) throw new Error("Git is not in the middle of it");
			if (step === "skip" && kind === "merge") {
				throw new Error("A merge has nothing to skip");
			}
			if (step === "abort") {
				await run(dir, [COMMANDS[kind], "--abort"]);
				return false;
			}
			if (step === "continue" && (await unmerged(dir)).length > 0) {
				throw new Error("Resolve every conflict first");
			}
			return conflicting(dir, [COMMANDS[kind], `--${step}`]);
		});

	const perform = async (
		dir: string,
		action: GitRun,
		context: RunContext,
	): Promise<boolean> => {
		switch (action.kind) {
			case "fetch":
				await tasks.run(
					dir,
					"fetch",
					["fetch", "--all", "--prune", "--progress"],
					context.report,
				);
				return false;
			case "push":
				await push(dir, action.force, context);
				return false;
			case "pull": {
				await settled(dir);
				const { remote } = await upstreamOf(dir);
				await tasks.run(
					dir,
					"pull",
					["fetch", "--prune", "--progress", remote],
					context.report,
				);
				return exclusive(dir, () =>
					conflicting(dir, [
						...(action.method === "rebase"
							? ["rebase"]
							: ["merge", "--ff-only"]),
						"--autostash",
						"@{upstream}",
					]),
				);
			}
			case "update":
				return exclusive(dir, async () => {
					await settled(dir);
					await onBranch(dir);
					const { branch, method } = action;
					const ref = (
						await Promise.all(
							[`refs/heads/${branch}`, `refs/remotes/${branch}`].map(
								async (full) =>
									(await refs.exists(dir, full)) ? full : undefined,
							),
						)
					).find(Boolean);
					if (ref === undefined) throw new Error(`No branch ${branch}`);
					return conflicting(dir, [
						method,
						...(method === "merge" ? ["--no-edit"] : []),
						"--autostash",
						// The short name, which a merge's message then uses.
						branch,
					]);
				});
			case "continue":
			case "skip":
			case "abort":
				return proceed(dir, action.kind);
			case "resolve":
				await resolve(dir, action.path, action.take);
				return false;
			case "stash":
				await settled(dir);
				await stashes.push(dir, action.message);
				return false;
			case "stashApply":
				await settled(dir);
				return stashes.apply(
					dir,
					action.stash,
					(args) => conflicting(dir, args),
					action.drop,
				);
			case "stashDrop":
				await stashes.drop(dir, action.stash);
				return false;
		}
	};

	return async (
		dir: string,
		action: GitRun,
		context: RunContext,
	): Promise<GitRunResult> => ({
		conflicts: await perform(dir, action, context),
	});
};
