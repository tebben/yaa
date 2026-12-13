import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { errorMessage } from "@yaa/contracts/errors";
import type { IssueRef } from "@yaa/contracts/issue-tracker";
import type { PermissionMode } from "@yaa/contracts/permission-modes";
import type {
	BranchStatus,
	CreateWorktreeResult,
	DeleteCheck,
	Worktree,
	WorktreeRequest,
} from "@yaa/contracts/projects";
import type { CoreSettings } from "@yaa/contracts/settings";
import { branchName } from "@yaa/contracts/worktree-name";
import type { GitService } from "../git/git-service.ts";
import type { MachineFiles } from "../machine/machine.ts";
import type { StepsRunner } from "../steps/worktree-steps.ts";
import { createRemovedStore } from "../storage/removed-store.ts";
import {
	expandHome,
	type ProjectRow,
	projectRow,
	WORKTREE_COLUMNS,
	type WorktreeRow,
	worktreeRow,
} from "./rows.ts";

export type Worktrees = {
	// Local branches, then remote ones as `<remote>/<branch>`.
	branches(project: string): Promise<string[]>;
	// `issue` is the one the worktree is started from, kept with it. With
	// `branch` non-empty, creates that branch from `base`; empty, checks out
	// `base` itself.
	create(params: {
		project: string;
		branch: string;
		base: string;
		issue?: IssueRef | undefined;
	}): Promise<CreateWorktreeResult>;
	// Fetches `ref` of origin into a new local branch and checks it out in a
	// worktree, as for a change request, a fork's included.
	createFromRef(params: {
		project: string;
		branch: string;
		ref: string;
	}): Promise<CreateWorktreeResult>;
	// The worktree's folder.
	folder(id: string): string;
	status(id: string): Promise<BranchStatus>;
	// Stops what runs in the worktree and keeps everything else.
	archive(id: string): Promise<void>;
	// Puts an archived worktree back in use.
	restore(id: string): Promise<{ problem?: string }>;
	deleteCheck(id: string): Promise<DeleteCheck>;
	// Removes the folder after teardown and deletes the local branch, and
	// the branch's upstream once its request is merged. `force` loses
	// uncommitted changes and unpushed commits.
	delete(id: string, force: boolean): Promise<{ problem?: string }>;
	// Removes the folder and keeps the branch, for a worktree made on a
	// branch that was there before it.
	remove(id: string, force: boolean): Promise<{ problem?: string }>;
	// Without a mode the worktree follows the default.
	setPermissionMode(id: string, mode: PermissionMode | undefined): void;
	// Keeps the latest request core saw for the worktree's branch.
	setRequest(id: string, request: WorktreeRequest): void;
	// The worktrees whose folder is being removed: still listed, but no
	// longer in use, so nothing watches or runs in a folder as it goes.
	leaving(): ReadonlySet<string>;
	onChange(listener: () => void): void;
};

type WorktreesOptions = {
	db: DatabaseSync;
	git: Pick<
		GitService,
		| "shared"
		| "remote"
		| "status"
		| "branches"
		| "unpushed"
		| "upstream"
		| "commitOf"
	>;
	// The settings in use at the project.
	settings(project: string): Pick<CoreSettings, "worktree.directory">;
	steps: Pick<StepsRunner, "setup" | "teardown" | "stop">;
	// A worktree was made in the project, as its setup starts.
	onCreated(project: string, worktree: Worktree): void;
	// A worktree's folder is gone and it left the list.
	onRemoved(worktree: string): void;
	// The machine a project's or worktree's folder is on: its files, and
	// what a leading ~ in a path stands for there.
	machineAt(dir: string): { home: string; files: Pick<MachineFiles, "stat"> };
	// Says that a folder about to be made is on a project's machine, until
	// the list holds it.
	claim(dir: string, of: string): () => void;
	newId?: () => string;
	now?: () => number;
};

// The lowest index from 1 up that none of `taken` holds.
const freeIndex = (taken: ReadonlySet<number>) => {
	let index = 1;
	while (taken.has(index)) index += 1;
	return index;
};

// Creating, archiving and deleting worktrees (docs/spec/02-worktrees.md). Git does
// the work, through the queue for the repository's shared state; the
// database keeps the list, with each worktree's stable index. The project's
// steps run after create and before the folder is removed.
export const createWorktrees = ({
	db,
	git,
	settings,
	steps,
	onCreated,
	onRemoved,
	machineAt,
	claim,
	newId = randomUUID,
	now = Date.now,
}: WorktreesOptions): Worktrees => {
	const exists = async (path: string) =>
		(await machineAt(path).files.stat(path)) !== undefined;
	const selectProject = db.prepare(
		"SELECT id, path, name, default_branch, ssh_host FROM projects WHERE id = ?",
	);
	const selectWorktree = db.prepare(
		`SELECT ${WORKTREE_COLUMNS} FROM worktrees WHERE id = ?`,
	);
	const selectIndexes = db.prepare(
		"SELECT idx FROM worktrees WHERE project_id = ?",
	);
	const insert = db.prepare(
		"INSERT INTO worktrees (id, project_id, branch, path, idx, created_at, issue) VALUES (?, ?, ?, ?, ?, ?, ?)",
	);
	const removed = createRemovedStore(db, now);
	const setArchived = db.prepare(
		"UPDATE worktrees SET archived_at = ? WHERE id = ?",
	);
	const countChats = db.prepare(
		"SELECT COUNT(*) AS count FROM chats WHERE worktree_id = ?",
	);
	const setMode = db.prepare(
		"UPDATE worktrees SET permission_mode = ? WHERE id = ?",
	);
	// Written only when it changed, so a poll that finds the same request
	// does not announce the project list again.
	const setStoredRequest = db.prepare(
		"UPDATE worktrees SET request = ? WHERE id = ? AND request IS NOT ?",
	);
	const listeners = new Set<() => void>();
	const leaving = new Set<string>();
	const changed = () => {
		for (const listener of listeners) listener();
	};

	const project = (id: string) => {
		const found = selectProject.get(id);
		if (found === undefined) throw new Error(`No project ${id}`);
		return projectRow.parse(found);
	};
	const worktree = (id: string): WorktreeRow => {
		const found = selectWorktree.get(id);
		if (found === undefined) throw new Error(`No worktree ${id}`);
		return worktreeRow.parse(found);
	};
	// The main checkout is the project's own folder: archiving and deleting
	// are for the worktrees yaa created.
	const created = (id: string) => {
		const found = worktree(id);
		if (found.index === 0) {
			throw new Error(
				"The main checkout is the project; it cannot be archived or deleted",
			);
		}
		return { found, repo: project(found.projectId) };
	};
	// The number of the merged request whose head is the branch's tip: a
	// squash or rebase merge leaves the commits off the target, and the host
	// deletes the branch, yet they are what the request merged.
	const mergedRequest = async (found: WorktreeRow, repo: ProjectRow) => {
		const tip = await git.commitOf(repo.path, `refs/heads/${found.branch}`);
		return found.request?.state === "merged" && found.request.headSha === tip
			? found.request.number
			: null;
	};
	// The branch's upstream, while the remote still has it: a host that
	// deleted the branch after a merge leaves nothing to delete there.
	const remoteBranch = async (found: WorktreeRow, repo: ProjectRow) => {
		const upstream = await git.upstream(repo.path, found.branch);
		if (upstream === undefined) return undefined;
		const tracked = await git.commitOf(
			repo.path,
			`refs/remotes/${upstream.remote}/${upstream.branch}`,
		);
		return tracked === undefined ? undefined : upstream;
	};
	// Takes the folder away after teardown, and the worktree off the list
	// with what belongs to it; the database keeps that it was there, for its
	// usage (docs/spec/08-usage-cost.md).
	const removeFolder = async (
		found: WorktreeRow,
		repo: ProjectRow,
		force: boolean,
	): Promise<{ problem?: string }> => {
		const folder = await exists(found.path);
		if (folder) {
			const { problem } = await steps.teardown({
				worktree: found.id,
				index: found.index,
				path: found.path,
				checkout: repo.path,
			});
			if (problem !== undefined) {
				return {
					problem: `Teardown failed, so the worktree is kept: ${problem}`,
				};
			}
		} else {
			await steps.stop(found.id);
		}
		// Out of use before git deletes the folder, or watching it would
		// report every file as it goes.
		leaving.add(found.id);
		changed();
		try {
			// A folder removed outside yaa leaves git a record to prune.
			await git.shared(
				repo.path,
				folder
					? ["worktree", "remove", ...(force ? ["--force"] : []), found.path]
					: ["worktree", "prune"],
			);
		} catch (error) {
			leaving.delete(found.id);
			changed();
			return { problem: errorMessage(error) };
		}
		leaving.delete(found.id);
		removed.worktree(found.id);
		onRemoved(found.id);
		changed();
		return {};
	};
	const nextIndex = (projectId: string) =>
		freeIndex(
			new Set(selectIndexes.all(projectId).map((raw) => Number(raw["idx"]))),
		);

	// The worktree's branch, and what `git worktree add` gets before and
	// after the path.
	const plan = (
		branch: string,
		base: string,
		branches: { local: string[]; remote: string[] },
	):
		| { branch: string; options: string[]; start: string }
		| { problem: string } => {
		if (branch.trim() !== "") {
			const name = branchName(branch);
			if ("problem" in name) return name;
			if (branches.local.includes(name.branch)) {
				return {
					problem: `Branch ${name.branch} exists already: create from it without a name`,
				};
			}
			// Without tracking, the new branch does not push to its base.
			return {
				branch: name.branch,
				options: ["--no-track", "-b", name.branch],
				start: base,
			};
		}
		if (branches.local.includes(base)) {
			return { branch: base, options: [], start: base };
		}
		if (branches.remote.includes(base)) {
			const branch = base.slice(base.indexOf("/") + 1);
			return branches.local.includes(branch)
				? { branch, options: [], start: branch }
				: { branch, options: ["--track", "-b", branch], start: base };
		}
		return { problem: `No branch ${base}` };
	};

	// Adds the worktree for a planned branch and records it, with the issue it
	// is started from.
	const add = async (
		repo: ProjectRow,
		planned: { branch: string; options: string[]; start: string },
		issue?: IssueRef,
	): Promise<CreateWorktreeResult> => {
		const directory = expandHome(
			settings(repo.id)["worktree.directory"],
			machineAt(repo.path).home,
		);
		const path = join(
			directory,
			repo.name,
			planned.branch.replaceAll("/", "-"),
		);
		const release = claim(path, repo.path);
		try {
			if (await exists(path)) return { problem: `${path} exists already` };
			await git.shared(repo.path, [
				"worktree",
				"add",
				...planned.options,
				path,
				planned.start,
			]);
		} catch (error) {
			release();
			return { problem: errorMessage(error) };
		}
		const added: Worktree = {
			id: newId(),
			branch: planned.branch,
			path,
			index: nextIndex(repo.id),
			archived: false,
			...(issue === undefined ? {} : { issue }),
		};
		insert.run(
			added.id,
			repo.id,
			added.branch,
			path,
			added.index,
			now(),
			issue === undefined ? null : JSON.stringify(issue),
		);
		release();
		changed();
		// Setup may take long: the worktree is usable meanwhile, and the
		// runner records how it went.
		steps.setup({
			worktree: added.id,
			index: added.index,
			path,
			checkout: repo.path,
		});
		onCreated(repo.id, added);
		return { worktree: added };
	};

	return {
		async branches(id) {
			const { local, remote } = await git.branches(project(id).path);
			return [...local, ...remote];
		},
		async create({ project: projectId, branch, base, issue }) {
			const repo = project(projectId);
			let planned: ReturnType<typeof plan>;
			try {
				planned = plan(branch, base, await git.branches(repo.path));
			} catch (error) {
				return { problem: errorMessage(error) };
			}
			if ("problem" in planned) return planned;
			return add(repo, planned, issue);
		},
		async createFromRef({ project: projectId, branch, ref }) {
			const repo = project(projectId);
			try {
				const existsLocally = (await git.branches(repo.path)).local.includes(
					branch,
				);
				if (existsLocally) {
					// Fast-forward an existing local branch to the request's ref when
					// possible; if it has local commits, diverged, or is checked out
					// elsewhere, keep it as-is.
					await git
						.remote(repo.path, [
							"fetch",
							"--quiet",
							"origin",
							`${ref}:refs/heads/${branch}`,
						])
						.catch(() => undefined);
				} else {
					await git.remote(repo.path, [
						"fetch",
						"--quiet",
						"origin",
						`${ref}:refs/heads/${branch}`,
					]);
				}
			} catch (error) {
				return { problem: errorMessage(error) };
			}
			const result = await add(repo, { branch, options: [], start: branch });
			if (
				"problem" in result &&
				/already (?:used by worktree|checked out)/i.test(result.problem)
			) {
				try {
					await git.remote(repo.path, ["fetch", "--quiet", "origin", ref]);
				} catch (error) {
					return { problem: errorMessage(error) };
				}
				return add(repo, {
					branch,
					options: ["--detach"],
					start: "FETCH_HEAD",
				});
			}
			return result;
		},
		folder: (id) => worktree(id).path,
		async status(id) {
			return git.status(worktree(id).path);
		},
		// Nothing runs in an archived worktree, and nothing of it is lost.
		async archive(id) {
			created(id);
			await steps.stop(id);
			setArchived.run(now(), id);
			changed();
		},
		async restore(id) {
			const { found } = created(id);
			if (!(await exists(found.path))) {
				return {
					problem: `${found.path} is gone: delete the worktree to clear it`,
				};
			}
			setArchived.run(null, id);
			changed();
			return {};
		},
		async deleteCheck(id) {
			const { found, repo } = created(id);
			const folder = await exists(found.path);
			const [status, unpushed, remote, merged] = await Promise.all([
				folder ? git.status(found.path) : undefined,
				git.unpushed(repo.path, found.branch, repo.default_branch),
				remoteBranch(found, repo),
				mergedRequest(found, repo),
			]);
			return {
				folder,
				changes: status?.changes ?? 0,
				unpushed: merged === null ? unpushed : 0,
				chats: Number(countChats.get(id)?.["count"] ?? 0),
				remoteBranch:
					remote === undefined ? null : `${remote.remote}/${remote.branch}`,
				merged,
			};
		},
		async delete(id, force) {
			const { found, repo } = created(id);
			// Read before the branch, and its tracking config, are deleted.
			const [remote, merged] = await Promise.all([
				remoteBranch(found, repo),
				mergedRequest(found, repo),
			]);
			const { problem } = await removeFolder(found, repo, force);
			if (problem !== undefined) return { problem };
			try {
				// A merged request holds the branch's commits, even squashed.
				await git.shared(repo.path, [
					"branch",
					force || merged !== null ? "-D" : "-d",
					found.branch,
				]);
			} catch (error) {
				return {
					problem: `The worktree is deleted, but not its branch: ${errorMessage(error)}`,
				};
			}
			if (merged === null || remote === undefined) return {};
			try {
				await git.remote(repo.path, [
					"push",
					remote.remote,
					"--delete",
					remote.branch,
				]);
			} catch (error) {
				return {
					problem: `The worktree is deleted, but its branch on ${remote.remote} is kept: ${errorMessage(error)}`,
				};
			}
			return {};
		},
		async remove(id, force) {
			const { found, repo } = created(id);
			return removeFolder(found, repo, force);
		},
		setPermissionMode(id, mode) {
			if (Number(setMode.run(mode ?? null, id).changes) === 0) {
				throw new Error(`No worktree ${id}`);
			}
			changed();
		},
		setRequest(id, request) {
			const value = JSON.stringify(request);
			if (Number(setStoredRequest.run(value, id, value).changes) > 0) {
				changed();
			}
		},
		leaving: () => leaving,
		onChange(listener) {
			listeners.add(listener);
		},
	};
};
