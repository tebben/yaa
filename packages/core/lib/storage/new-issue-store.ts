import type { DatabaseSync } from "node:sqlite";
import {
	type RememberedFields,
	rememberedFields,
} from "@yaa/contracts/new-issue";
import * as z from "zod";

// What New issue keeps for each project (docs/spec/04-connectors.md): the
// fields the last issue it created used.
export type NewIssueStore = {
	get(project: string): { remembered: RememberedFields | null };
	remember(project: string, fields: RememberedFields): void;
};

const row = z.object({ remembered: z.string() });

export const createNewIssueStore = (db: DatabaseSync): NewIssueStore => {
	const select = db.prepare(
		"SELECT remembered FROM new_issues WHERE project_id = ?",
	);
	const upsert = db.prepare(
		`INSERT INTO new_issues (project_id, remembered) VALUES (?, ?)
		ON CONFLICT (project_id) DO UPDATE SET remembered = excluded.remembered`,
	);
	return {
		get(project) {
			const found = select.get(project);
			if (found === undefined) return { remembered: null };
			const { remembered } = row.parse(found);
			return { remembered: rememberedFields.parse(JSON.parse(remembered)) };
		},
		remember(project, fields) {
			upsert.run(project, JSON.stringify(rememberedFields.parse(fields)));
		},
	};
};
