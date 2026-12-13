import type { DatabaseSync } from "node:sqlite";
import {
	type WorkflowDefinition,
	workflowDefinition,
	workflowScope,
} from "@yaa/contracts/workflow";
import { type RunEvent, runEvent } from "@yaa/contracts/workflow-run";
import * as z from "zod";

// A run as stored: what it ran, where, and its log.
export type StoredRun = {
	id: string;
	project: string;
	workflow: string;
	scope: z.infer<typeof workflowScope>;
	definition: WorkflowDefinition;
	events: { at: number; event: RunEvent }[];
};

export type WorkflowRunStore = {
	create(run: Omit<StoredRun, "events">, at: number): void;
	append(run: string, seq: number, at: number, event: RunEvent): void;
	ended(run: string, at: number): void;
	all(): StoredRun[];
	// Removes the runs that ended before `at`, with their logs.
	prune(at: number): void;
};

const runRow = z.object({
	id: z.string(),
	project_id: z.string(),
	workflow_id: z.string(),
	scope: workflowScope,
	definition: z.string(),
});
const eventRow = z.object({
	run_id: z.string(),
	at: z.number(),
	event: z.string(),
});

export const createWorkflowRunStore = (db: DatabaseSync): WorkflowRunStore => {
	const insertRun = db.prepare(
		`INSERT INTO workflow_runs (id, project_id, workflow_id, scope, definition, started_at)
		VALUES (?, ?, ?, ?, ?, ?)`,
	);
	const insertEvent = db.prepare(
		"INSERT INTO workflow_run_events (run_id, seq, at, event) VALUES (?, ?, ?, ?)",
	);
	const setEnded = db.prepare(
		"UPDATE workflow_runs SET ended_at = ? WHERE id = ?",
	);
	const selectRuns = db.prepare(
		"SELECT id, project_id, workflow_id, scope, definition FROM workflow_runs ORDER BY started_at",
	);
	const selectEvents = db.prepare(
		"SELECT run_id, at, event FROM workflow_run_events ORDER BY run_id, seq",
	);
	const deleteEnded = db.prepare(
		"DELETE FROM workflow_runs WHERE ended_at IS NOT NULL AND ended_at < ?",
	);
	return {
		create({ id, project, workflow, scope, definition }, at) {
			insertRun.run(
				id,
				project,
				workflow,
				scope,
				JSON.stringify(definition),
				at,
			);
		},
		append(run, seq, at, event) {
			insertEvent.run(run, seq, at, JSON.stringify(runEvent.parse(event)));
		},
		ended(run, at) {
			setEnded.run(at, run);
		},
		all() {
			const events = new Map<string, StoredRun["events"]>();
			for (const raw of selectEvents.all()) {
				const row = eventRow.parse(raw);
				const list = events.get(row.run_id) ?? [];
				list.push({ at: row.at, event: runEvent.parse(JSON.parse(row.event)) });
				events.set(row.run_id, list);
			}
			return selectRuns.all().map((raw) => {
				const row = runRow.parse(raw);
				return {
					id: row.id,
					project: row.project_id,
					workflow: row.workflow_id,
					scope: row.scope,
					definition: workflowDefinition.parse(JSON.parse(row.definition)),
					events: events.get(row.id) ?? [],
				};
			});
		},
		prune(at) {
			deleteEnded.run(at);
		},
	};
};
