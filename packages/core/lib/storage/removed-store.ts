import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";
import { inTransaction } from "./transaction.ts";

// What yaa no longer lists but keeps the usage of
// (docs/spec/08-usage-cost.md).
export type RemovedStore = {
	// Takes a worktree off the list, keeping that it was there.
	worktree(id: string): void;
	// The same for a project and all its worktrees. False when it is not listed.
	project(id: string): boolean;
	// The id the project at `path` had when it was removed, which it takes up
	// again, with its usage, as it is added back.
	restore(path: string): string | undefined;
};

const row = z.object({ id: z.string() });

export const createRemovedStore = (
	db: DatabaseSync,
	now: () => number = Date.now,
): RemovedStore => {
	const keepWorktrees = db.prepare(
		`INSERT INTO removed_worktrees (id, project_id, branch, removed_at, request)
		SELECT id, project_id, branch, ?1, request FROM worktrees
		WHERE id = ?2 OR project_id = ?2`,
	);
	const deleteWorktree = db.prepare("DELETE FROM worktrees WHERE id = ?");
	const keepProject = db.prepare(
		`INSERT INTO removed_projects (path, id, removed_at)
		SELECT path, id, ? FROM projects WHERE id = ?`,
	);
	const deleteProject = db.prepare("DELETE FROM projects WHERE id = ?");
	const takeProject = db.prepare(
		"DELETE FROM removed_projects WHERE path = ? RETURNING id",
	);
	// Gives the disk back the pages the removed chats held.
	const vacuum = () => db.exec("PRAGMA incremental_vacuum");
	return {
		worktree(id) {
			inTransaction(db, () => {
				keepWorktrees.run(now(), id);
				deleteWorktree.run(id);
			});
			vacuum();
		},
		project(id) {
			let removed = false;
			inTransaction(db, () => {
				const at = now();
				keepWorktrees.run(at, id);
				keepProject.run(at, id);
				// Its worktrees go with it.
				removed = Number(deleteProject.run(id).changes) > 0;
			});
			if (removed) vacuum();
			return removed;
		},
		restore(path) {
			const found = takeProject.get(path);
			return found === undefined ? undefined : row.parse(found).id;
		},
	};
};
