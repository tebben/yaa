import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";

// The scenes open over the window, to open again at start
// (docs/decisions/0123-yap-and-scenes.md).
export type SceneStore = {
	getOpen(): readonly string[];
	saveOpen(ids: readonly string[]): void;
};

const row = z.object({ value: z.string() });
const ids = z.array(z.string());

export const createSceneStore = (db: DatabaseSync): SceneStore => {
	const select = db.prepare(
		"SELECT value FROM app_state WHERE key = 'openScenes'",
	);
	const upsert = db.prepare(
		`INSERT INTO app_state (key, value) VALUES ('openScenes', ?)
		ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
	);
	return {
		getOpen() {
			const found = select.get();
			return found === undefined
				? []
				: ids.parse(JSON.parse(row.parse(found).value));
		},
		saveOpen(open) {
			upsert.run(JSON.stringify(ids.parse(open)));
		},
	};
};
