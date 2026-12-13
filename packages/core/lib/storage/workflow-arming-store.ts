import type { DatabaseSync } from "node:sqlite";
import { type WorkflowScope, workflowScope } from "@yaa/contracts/workflow";
import * as z from "zod";

// A workflow armed in a project (docs/spec/10-workflows.md, Triggers).
export type Arming = {
	project: string;
	scope: WorkflowScope;
	workflow: string;
	// The definition it was armed with; a file that changed disarms it.
	hash: string;
	pushWithoutAsking: boolean;
	armedAt: number;
	lastFired: number | null;
};

export type WorkflowArmingStore = {
	all(): Arming[];
	arm(arming: Omit<Arming, "lastFired">): void;
	disarm(project: string, scope: WorkflowScope, workflow: string): void;
	fired(
		project: string,
		scope: WorkflowScope,
		workflow: string,
		at: number,
	): void;
};

const row = z.object({
	project_id: z.string(),
	scope: workflowScope,
	workflow_id: z.string(),
	definition_hash: z.string(),
	push_without_asking: z.number(),
	armed_at: z.number(),
	last_fired: z.number().nullable(),
});

export const createWorkflowArmingStore = (
	db: DatabaseSync,
): WorkflowArmingStore => {
	const select = db.prepare(
		"SELECT project_id, scope, workflow_id, definition_hash, push_without_asking, armed_at, last_fired FROM workflow_arming",
	);
	const upsert = db.prepare(
		`INSERT INTO workflow_arming (project_id, scope, workflow_id, definition_hash, push_without_asking, armed_at, last_fired)
		VALUES (?, ?, ?, ?, ?, ?, NULL)
		ON CONFLICT (project_id, scope, workflow_id) DO UPDATE SET
			definition_hash = excluded.definition_hash,
			push_without_asking = excluded.push_without_asking,
			armed_at = excluded.armed_at,
			last_fired = NULL`,
	);
	const remove = db.prepare(
		"DELETE FROM workflow_arming WHERE project_id = ? AND scope = ? AND workflow_id = ?",
	);
	const setFired = db.prepare(
		"UPDATE workflow_arming SET last_fired = ? WHERE project_id = ? AND scope = ? AND workflow_id = ?",
	);
	return {
		all: () =>
			select.all().map((raw) => {
				const found = row.parse(raw);
				return {
					project: found.project_id,
					scope: found.scope,
					workflow: found.workflow_id,
					hash: found.definition_hash,
					pushWithoutAsking: found.push_without_asking === 1,
					armedAt: found.armed_at,
					lastFired: found.last_fired,
				};
			}),
		arm({ project, scope, workflow, hash, pushWithoutAsking, armedAt }) {
			upsert.run(
				project,
				scope,
				workflow,
				hash,
				pushWithoutAsking ? 1 : 0,
				armedAt,
			);
		},
		disarm(project, scope, workflow) {
			remove.run(project, scope, workflow);
		},
		fired(project, scope, workflow, at) {
			setFired.run(at, project, scope, workflow);
		},
	};
};
