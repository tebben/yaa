import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { errorMessage } from "@yaa/contracts/errors";
import type { IssueRef } from "@yaa/contracts/issue-tracker";
import type { PermissionMode } from "@yaa/contracts/permission-modes";
import type {
	AdoptWorktreeResult,
	BranchStatus,
	CreateWorktreeResult,
	DeleteCheck,
	FoundWorktree,
	RefWorktreeResult,
	Worktree,
	WorktreeRequest,
} from "@yaa/contracts/projects";
import type { CoreSettings } from "@yaa/contracts/settings";
import { branchName } from "@yaa/contracts/worktree-name";
import type { GitService } from "../git/git-service.ts";
import type { GitWorktree } from "../git/parse-worktree-list.ts";
import type { MachineFiles } from "../machine/machine.ts";
import type { StepsRunner } from "../steps/worktree-steps.ts";
import { createRemovedStore } from "../storage/removed-store.ts";
import {
	expandHome,
	type ProjectRow,
	projectRow,
	toWorktree,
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
	// The worktree of a change request's branch, a fork's included, whose
	// head is `ref` of origin. Where git has the branch checked out already,
	// that worktree, adopted when yaa does not list it; otherwise a new one,
	// with the branch fetched from `ref` or fast-forwarded to it. Never
	// detached: a local branch the request's head would move back is kept as
	// it is, and `note` says so, as it does for a checked out branch that is
	// not at the request's head.
	forRef(params: {
		project: string;
		branch: string;
		ref: string;
	}): Promise<RefWorktreeResult>;
	// The checkouts git has of the project that yaa does not list, wherever
	// their folders are.
	found(project: string): Promise<FoundWorktree[]>;
	// Lists the checkout holding `path`, made outside yaa, as a worktree of
	// its project, without running setup steps; one listed already is given
	// back. With `project`, git is asked there, on the project's machine, as
	// `found` lists them; without, the project is the listed one whose main
	// checkout holds `path`. Undefined when `path` is in no checkout of that
	// project other than its main one.
	adopt(
		path: string,
		project?: string,
	): Promise<AdoptWorktreeResult | undefined>;
	// Reads the branch checked out in the worktree again, after git's view
	// of it changed.
	refreshBranch(id: string): Promise<void>;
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
		| "mainCheckout"
		| "worktrees"
		| "currentBranch"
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

// Folders as git and the system's picker give them, compared alike.
const samePath = (path: string) =>
	path.replaceAll("\\", "/").replace(/\/+$/, "");

// Whether `folder` is `path` or holds it.
const holds = (folder: string, path: string) => {
	const outer = samePath(folder);
	const inner = samePath(path);
	return inner === outer || inner.startsWith(`${outer}/`);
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
	const selectProjects = db.prepare(
		"SELECT id, path, name, default_branch, ssh_host FROM projects",
	);
	const selectListed = db.prepare(
		`SELECT ${WORKTREE_COLUMNS} FROM worktrees WHERE project_id = ?`,
	);
	const selectIndexes = db.prepare(
		"SELECT idx FROM worktrees WHERE project_id = ?",
	);
	// Written only when git has another branch there.
	const setBranch = db.prepare(
		"UPDATE worktrees SET branch = ? WHERE id = ? AND branch IS NOT ?",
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
	// The newest branch read of each worktree: one that ends after a later
	// one started read git before the later change, and is dropped.
	let reads = 0;
	const newestRead = new Map<string, number>();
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
	const listed = (projectId: string) =>
		selectListed.all(projectId).map((raw) => worktreeRow.parse(raw));
	const listedAt = (projectId: string, path: string) =>
		listed(projectId).find((one) => samePath(one.path) === samePath(path));
	// Keeps each listed worktree's branch as git has it: a branch switched
	// outside yaa shows, and a request finds the worktree its branch is in. A
	// detached checkout, as in a rebase, keeps the branch it had.
	const syncBranches = (repo: ProjectRow, entries: readonly GitWorktree[]) => {
		let any = false;
		for (const one of listed(repo.id)) {
			const branch = entries.find(
				(entry) => samePath(entry.path) === samePath(one.path),
			)?.branch;
			if (branch === undefined || branch === null) continue;
			any = Number(setBranch.run(branch, one.id, branch).changes) > 0 || any;
		}
		if (any) changed();
	};
	// Lists a worktree on the list with the next free index.
	const record = (
		repo: ProjectRow,
		branch: string,
		path: string,
		issue?: IssueRef,
	): Worktree => {
		const added: Worktree = {
			id: newId(),
			branch,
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
		changed();
		return added;
	};
	// Lists a checkout git has and yaa does not. Its setup ran outside yaa,
	// so no step runs, and it was not created, so nothing that waits for a
	// new worktree starts.
	const adoptEntry = (
		repo: ProjectRow,
		entry: GitWorktree,
	): CreateWorktreeResult => {
		const known = listedAt(repo.id, entry.path);
		if (known !== undefined) return { worktree: toWorktree(known) };
		if (entry.prunable) {
			return {
				problem: `${entry.path} is gone: git lists it until it is pruned`,
			};
		}
		if (entry.branch === null) {
			return {
				problem: `${entry.path} is on no branch: check out a branch there, then add it`,
			};
		}
		return { worktree: record(repo, entry.branch, entry.path) };
	};
	// The listed project whose main checkout git names for the folder.
	const projectOf = async (path: string) => {
		const main = await git.mainCheckout(path).catch(() => undefined);
		if (main === undefined) return undefined;
		return selectProjects
			.all()
			.map((raw) => projectRow.parse(raw))
			.find((one) => samePath(one.path) === samePath(main));
	};
	// Whether the branch is where the request's head is, said when it is not.
	const compare = async (
		repo: ProjectRow,
		branch: string,
		ref: string,
		path: string,
	): Promise<string | undefined> => {
		try {
			await git.remote(repo.path, ["fetch", "--quiet", "origin", ref]);
		} catch (error) {
			return `Could not fetch the request to compare ${branch} with it: ${errorMessage(error)}`;
		}
		const [head, tip] = await Promise.all([
			git.commitOf(repo.path, "FETCH_HEAD"),
			git.commitOf(repo.path, `refs/heads/${branch}`),
		]);
		return head === tip
			? undefined
			: `${branch} in ${path} is not at the request's head: pull or push there to line them up`;
	};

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
		const added = record(repo, planned.branch, path, issue);
		release();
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
		async forRef({ project: projectId, branch, ref }) {
			const repo = project(projectId);
			try {
				const entries = await git.worktrees(repo.path);
				syncBranches(repo, entries);
				const holder = entries.find(
					(entry) => entry.branch === branch && !entry.prunable,
				);
				if (holder !== undefined) {
					const known = listedAt(repo.id, holder.path);
					const held =
						known === undefined
							? adoptEntry(repo, holder)
							: { worktree: toWorktree(known) };
					if ("problem" in held) return held;
					const note = await compare(repo, branch, ref, holder.path);
					return {
						worktree: held.worktree,
						how: known === undefined ? "adopted" : "listed",
						...(note === undefined ? {} : { note }),
					};
				}
				const local = (await git.branches(repo.path)).local.includes(branch);
				let note: string | undefined;
				try {
					// Without a +, git only fast-forwards a branch that is there.
					await git.remote(repo.path, [
						"fetch",
						"--quiet",
						"origin",
						`${ref}:refs/heads/${branch}`,
					]);
				} catch (error) {
					if (!local) throw error;
					// Fetching the ref alone tells a failed fetch from a branch
					// that the request's head would move back.
					await git.remote(repo.path, ["fetch", "--quiet", "origin", ref]);
					note = `${branch} here has commits the request lacks, or the request was force-pushed, so it is kept as it is`;
				}
				const created = await add(repo, {
					branch,
					options: [],
					start: branch,
				});
				if ("problem" in created) return created;
				return {
					worktree: created.worktree,
					how: "created",
					...(note === undefined ? {} : { note }),
				};
			} catch (error) {
				return { problem: errorMessage(error) };
			}
		},
		async found(projectId) {
			const repo = project(projectId);
			const entries = await git.worktrees(repo.path);
			syncBranches(repo, entries);
			const known = listed(repo.id).map(({ path }) => samePath(path));
			return entries
				.filter(
					({ path, bare, prunable }) =>
						!bare && !prunable && !known.includes(samePath(path)),
				)
				.map(({ path, branch }) => ({ path, branch }));
		},
		async adopt(given, projectId) {
			const listedRepo =
				projectId === undefined ? undefined : project(projectId);
			const path = expandHome(
				given.trim(),
				machineAt(listedRepo?.path ?? given).home,
			);
			const repo = listedRepo ?? (await projectOf(path));
			if (repo === undefined) return undefined;
			const entries = await git.worktrees(repo.path);
			syncBranches(repo, entries);
			// The innermost checkout, as one may sit in another's folder.
			const [entry] = entries
				.filter((one) => !one.bare && holds(one.path, path))
				.sort((a, b) => b.path.length - a.path.length);
			if (entry === undefined || samePath(entry.path) === samePath(repo.path)) {
				return undefined;
			}
			const adopted = adoptEntry(repo, entry);
			return "problem" in adopted ? adopted : { project: repo.id, ...adopted };
		},
		async refreshBranch(id) {
			const found = worktree(id);
			const read = ++reads;
			newestRead.set(id, read);
			const branch = await git.currentBranch(found.path).catch(() => undefined);
			if (newestRead.get(id) !== read) return;
			newestRead.delete(id);
			if (branch === undefined) return;
			if (Number(setBranch.run(branch, id, branch).changes) > 0) changed();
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
