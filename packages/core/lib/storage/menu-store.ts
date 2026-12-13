import type { DatabaseSync } from "node:sqlite";
import { menuWidth } from "@yaa/contracts/menu";
import * as z from "zod";

// What the left menu reopens with: its width, and the projects folded in it.
export type MenuStore = {
	getWidth(): number | undefined;
	saveWidth(width: number): void;
	// A removed project's fold goes with it.
	getFolded(): readonly string[];
	saveFolded(project: string, folded: boolean): void;
};

const row = z.object({ value: z.string() });
const foldedRow = z.object({ project_id: z.string() });

export const createMenuStore = (db: DatabaseSync): MenuStore => {
	const select = db.prepare(
		"SELECT value FROM app_state WHERE key = 'menuWidth'",
	);
	const upsert = db.prepare(
		`INSERT INTO app_state (key, value) VALUES ('menuWidth', ?)
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
	);
	const selectFolded = db.prepare("SELECT project_id FROM folded_projects");
	const fold = db.prepare(
		"INSERT INTO folded_projects (project_id) VALUES (?) ON CONFLICT DO NOTHING",
	);
	const unfold = db.prepare("DELETE FROM folded_projects WHERE project_id = ?");
	return {
		getWidth() {
			const found = select.get();
			return found === undefined
				? undefined
				: menuWidth.parse(JSON.parse(row.parse(found).value));
		},
		saveWidth(width) {
			upsert.run(JSON.stringify(menuWidth.parse(width)));
		},
		getFolded() {
			return selectFolded
				.all()
				.map((found) => foldedRow.parse(found).project_id);
		},
		saveFolded(project, folded) {
			(folded ? fold : unfold).run(project);
		},
	};
};
