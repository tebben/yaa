import type { DatabaseSync } from "node:sqlite";
import { type ProjectViews, type View, view } from "@yaa/contracts/views";
import * as z from "zod";

// Each project's views and the view each worktree shows; both go with what
// they belong to. A view's layout is the renderer's text, stored as is.
export type ViewStore = {
	get(project: string): ProjectViews;
	save(project: string, views: readonly View[]): void;
	activate(worktree: string, view: string): void;
};

const listRow = z.object({ views: z.string() });
const activeRow = z.object({ worktree_id: z.string(), view_id: z.string() });

export const createViewStore = (db: DatabaseSync): ViewStore => {
	const select = db.prepare(
		"SELECT views FROM project_views WHERE project_id = ?",
	);
	const selectActive = db.prepare(
		`SELECT a.worktree_id, a.view_id FROM worktree_views AS a
		JOIN worktrees AS w ON w.id = a.worktree_id WHERE w.project_id = ?`,
	);
	const upsert = db.prepare(
		`INSERT INTO project_views (project_id, views) VALUES (?, ?)
		ON CONFLICT (project_id) DO UPDATE SET views = excluded.views`,
	);
	const upsertActive = db.prepare(
		`INSERT INTO worktree_views (worktree_id, view_id) VALUES (?, ?)
		ON CONFLICT (worktree_id) DO UPDATE SET view_id = excluded.view_id`,
	);
	return {
		get(project) {
			const found = select.get(project);
			return {
				views:
					found === undefined
						? []
						: z.array(view).parse(JSON.parse(listRow.parse(found).views)),
				active: Object.fromEntries(
					selectActive.all(project).map((row) => {
						const { worktree_id, view_id } = activeRow.parse(row);
						return [worktree_id, view_id];
					}),
				),
			};
		},
		save(project, views) {
			upsert.run(project, JSON.stringify(views));
		},
		activate(worktree, id) {
			upsertActive.run(worktree, id);
		},
	};
};
