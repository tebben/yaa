import type { DatabaseSync } from "node:sqlite";
import {
	type RememberedFields,
	rememberedFields,
	type UnsentIssue,
	unsentIssue,
} from "@yaa/contracts/new-issue";
import * as z from "zod";

// What New issue keeps for each project (docs/spec/04-connectors.md): the
// issue it has not sent, and the fields the last one it created used.
export type NewIssueStore = {
	get(project: string): {
		unsent: UnsentIssue | null;
		remembered: RememberedFields | null;
	};
	keep(project: string, unsent: UnsentIssue | null): void;
	remember(project: string, fields: RememberedFields): void;
};

const row = z.object({
	unsent: z.string().nullable(),
	remembered: z.string().nullable(),
});

const parsed = <T>(schema: z.ZodType<T>, text: string | null) =>
	text === null ? null : schema.parse(JSON.parse(text));

export const createNewIssueStore = (db: DatabaseSync): NewIssueStore => {
	const select = db.prepare(
		"SELECT unsent, remembered FROM new_issues WHERE project_id = ?",
	);
	const upsertUnsent = db.prepare(
		`INSERT INTO new_issues (project_id, unsent) VALUES (?, ?)
		ON CONFLICT (project_id) DO UPDATE SET unsent = excluded.unsent`,
	);
	const upsertRemembered = db.prepare(
		`INSERT INTO new_issues (project_id, remembered) VALUES (?, ?)
		ON CONFLICT (project_id) DO UPDATE SET remembered = excluded.remembered`,
	);
	return {
		get(project) {
			const found = select.get(project);
			if (found === undefined) return { unsent: null, remembered: null };
			const { unsent, remembered } = row.parse(found);
			return {
				unsent: parsed(unsentIssue, unsent),
				remembered: parsed(rememberedFields, remembered),
			};
		},
		keep(project, unsent) {
			upsertUnsent.run(
				project,
				unsent === null ? null : JSON.stringify(unsentIssue.parse(unsent)),
			);
		},
		remember(project, fields) {
			upsertRemembered.run(
				project,
				JSON.stringify(rememberedFields.parse(fields)),
			);
		},
	};
};
