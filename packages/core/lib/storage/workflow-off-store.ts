import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";

// The app workflows turned off in a project (docs/spec/10-workflows.md,
// Definition).
export type WorkflowOffStore = {
	// The projects each app workflow is off in, by workflow id.
	all(): Map<string, string[]>;
	set(project: string, workflow: string, off: boolean): void;
};

const row = z.object({ project_id: z.string(), workflow_id: z.string() });

export const createWorkflowOffStore = (db: DatabaseSync): WorkflowOffStore => {
	const select = db.prepare(
		"SELECT project_id, workflow_id FROM workflow_off ORDER BY project_id",
	);
	const insert = db.prepare(
		"INSERT OR IGNORE INTO workflow_off (project_id, workflow_id) VALUES (?, ?)",
	);
	const remove = db.prepare(
		"DELETE FROM workflow_off WHERE project_id = ? AND workflow_id = ?",
	);
	return {
		all() {
			const off = new Map<string, string[]>();
			for (const raw of select.all()) {
				const { project_id: project, workflow_id: workflow } = row.parse(raw);
				off.set(workflow, [...(off.get(workflow) ?? []), project]);
			}
			return off;
		},
		set(project, workflow, turnedOff) {
			(turnedOff ? insert : remove).run(project, workflow);
		},
	};
};
