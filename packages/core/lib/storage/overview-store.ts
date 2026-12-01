import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";

// Each project's overview layout, which goes with the project. The layout is
// the renderer's text, stored as is.
export type OverviewStore = {
	// Undefined before the first save or after a reset.
	get(project: string): string | undefined;
	// A null layout clears the saved overview so it returns to its defaults.
	save(project: string, layout: string | null): void;
};

const row = z.object({ layout: z.string() });

export const createOverviewStore = (db: DatabaseSync): OverviewStore => {
	const select = db.prepare(
		"SELECT layout FROM project_overview WHERE project_id = ?",
	);
	const remove = db.prepare(
		"DELETE FROM project_overview WHERE project_id = ?",
	);
	const upsert = db.prepare(
		`INSERT INTO project_overview (project_id, layout) VALUES (?, ?)
		ON CONFLICT (project_id) DO UPDATE SET layout = excluded.layout`,
	);
	return {
		get(project) {
			const found = select.get(project);
			return found === undefined ? undefined : row.parse(found).layout;
		},
		save(project, layout) {
			if (layout === null) remove.run(project);
			else upsert.run(project, layout);
		},
	};
};
