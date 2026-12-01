import type { DatabaseSync } from "node:sqlite";
import {
	type ProjectConnectorConfig,
	projectConnectorConfig,
} from "@yaa/contracts/connectors";
import * as z from "zod";

export type ProjectConnectorStore = {
	get(projectId: string): ProjectConnectorConfig;
	set(projectId: string, config: ProjectConnectorConfig): void;
};

const row = z.object({
	source_control: z.string().nullable(),
	issue_tracker: z.string().nullable(),
	config: z.string(),
});

const EMPTY: ProjectConnectorConfig = {
	sourceControl: null,
	issueTracker: null,
	config: {},
};

// Stores per-project connector overrides and settings until M6 project settings
// files take them over (docs/spec/04-connectors.md).
export const createProjectConnectorStore = (
	db: DatabaseSync,
): ProjectConnectorStore => {
	const select = db.prepare(
		"SELECT source_control, issue_tracker, config FROM project_connectors WHERE project_id = ?",
	);
	const upsert = db.prepare(
		`INSERT INTO project_connectors (project_id, source_control, issue_tracker, config)
		VALUES (?, ?, ?, ?)
		ON CONFLICT (project_id) DO UPDATE SET
			source_control = excluded.source_control,
			issue_tracker = excluded.issue_tracker,
			config = excluded.config`,
	);
	return {
		get(projectId) {
			const found = select.get(projectId);
			if (found === undefined) return EMPTY;
			const parsed = row.parse(found);
			return projectConnectorConfig.parse({
				sourceControl: parsed.source_control,
				issueTracker: parsed.issue_tracker,
				config: JSON.parse(parsed.config),
			});
		},
		set(projectId, next) {
			const validated = projectConnectorConfig.parse(next);
			upsert.run(
				projectId,
				validated.sourceControl,
				validated.issueTracker,
				JSON.stringify(validated.config),
			);
		},
	};
};
