import { randomUUID } from "node:crypto";
import { basename, isAbsolute } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { errorMessage } from "@yaa/contracts/errors";
import type {
	AddProjectResult,
	Project,
	Worktree,
} from "@yaa/contracts/projects";
import type { GitService } from "../git/git-service.ts";
import { createRemovedStore } from "../storage/removed-store.ts";
import { inTransaction } from "../storage/transaction.ts";
import {
	expandHome,
	projectRow,
	toWorktree,
	WORKTREE_COLUMNS,
	worktreeRow,
} from "./rows.ts";

export type Projects = {
	// In the order they were added, each with its worktrees.
	list(): Project[];
	// One listed worktree, read by itself.
	worktree(id: string): Worktree | undefined;
	// A listed worktree with its project.
	locate(id: string): { project: Project; worktree: Worktree } | undefined;
	add(path: string): Promise<AddProjectResult>;
	remove(id: string): void;
	onChange(listener: () => void): void;
};

type ProjectsOptions = {
	db: DatabaseSync;
	git: Pick<GitService, "mainCheckout" | "defaultBranch">;
	// What a leading ~ in a path stands for.
	home: string;
	newId?: () => string;
	now?: () => number;
};

// The projects in the database (docs/spec/02-worktrees.md). A project is
// stored by its main checkout, whichever of its folders was given, and the
// main checkout is its first worktree. Removing a project takes it and its
// worktrees off the list, keeps their usage and leaves every folder alone.
export const createProjects = ({
	db,
	git,
	home,
	newId = randomUUID,
	now = Date.now,
}: ProjectsOptions): Projects => {
	const selectAll = db.prepare(
		"SELECT id, path, name, default_branch FROM projects ORDER BY added_at, rowid",
	);
	const selectWorktrees = db.prepare(
		`SELECT ${WORKTREE_COLUMNS} FROM worktrees ORDER BY idx > 0, created_at, rowid`,
	);
	const selectWorktree = db.prepare(
		`SELECT ${WORKTREE_COLUMNS} FROM worktrees WHERE id = ?`,
	);
	const selectByPath = db.prepare("SELECT id FROM projects WHERE path = ?");
	const insert = db.prepare(
		"INSERT INTO projects (id, path, name, default_branch, added_at) VALUES (?, ?, ?, ?, ?)",
	);
	const insertMain = db.prepare(
		"INSERT INTO worktrees (id, project_id, branch, path, idx, created_at) VALUES (?, ?, ?, ?, 0, ?)",
	);
	const removed = createRemovedStore(db, now);
	const listeners = new Set<() => void>();

	const list = (): Project[] => {
		const worktrees = selectWorktrees
			.all()
			.map((raw) => worktreeRow.parse(raw));
		return selectAll.all().map((raw) => {
			const { id, path, name, default_branch } = projectRow.parse(raw);
			return {
				id,
				path,
				name,
				defaultBranch: default_branch,
				worktrees: worktrees
					.filter(({ projectId }) => projectId === id)
					.map(toWorktree),
			};
		});
	};
	const changed = () => {
		for (const listener of listeners) listener();
	};

	return {
		list,
		worktree(id) {
			const raw = selectWorktree.get(id);
			return raw === undefined ? undefined : toWorktree(worktreeRow.parse(raw));
		},
		locate(id) {
			for (const project of list()) {
				const found = project.worktrees.find((one) => one.id === id);
				if (found !== undefined) return { project, worktree: found };
			}
			return undefined;
		},
		async add(given) {
			const path = expandHome(given.trim(), home);
			if (!isAbsolute(path)) {
				return { problem: "Give the full path, or one that starts with ~" };
			}
			let checkout: string;
			let defaultBranch: string;
			try {
				checkout = await git.mainCheckout(path);
				defaultBranch = await git.defaultBranch(checkout);
			} catch (error) {
				return { problem: errorMessage(error) };
			}
			if (selectByPath.get(checkout) !== undefined) {
				return { problem: `${checkout} is already in the list` };
			}
			let id = newId();
			const main: Worktree = {
				id: newId(),
				branch: defaultBranch,
				path: checkout,
				index: 0,
				settled: false,
			};
			const at = now();
			inTransaction(db, () => {
				// A project added back takes up its id, and with it its usage.
				id = removed.restore(checkout) ?? id;
				insert.run(id, checkout, basename(checkout), defaultBranch, at);
				insertMain.run(main.id, id, defaultBranch, checkout, at);
			});
			changed();
			return {
				project: {
					id,
					name: basename(checkout),
					path: checkout,
					defaultBranch,
					worktrees: [main],
				},
			};
		},
		remove(id) {
			if (removed.project(id)) changed();
		},
		onChange(listener) {
			listeners.add(listener);
		},
	};
};
