import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";

// One value a plugin keeps for a project.
export type PluginProjectKey = { plugin: string; project: string; key: string };

// Plugins' values by project, which go with it. A value is the plugin's own
// text, stored as is.
export type PluginProjectStore = {
	get(at: PluginProjectKey): string | undefined;
	// A null value removes the key.
	set(at: PluginProjectKey, value: string | null): void;
};

const row = z.object({ value: z.string() });

export const createPluginProjectStore = (
	db: DatabaseSync,
): PluginProjectStore => {
	const where = "plugin = ? AND project_id = ? AND key = ?";
	const select = db.prepare(
		`SELECT value FROM plugin_project_storage WHERE ${where}`,
	);
	const remove = db.prepare(
		`DELETE FROM plugin_project_storage WHERE ${where}`,
	);
	const upsert = db.prepare(
		`INSERT INTO plugin_project_storage (plugin, project_id, key, value) VALUES (?, ?, ?, ?)
		ON CONFLICT (plugin, project_id, key) DO UPDATE SET value = excluded.value`,
	);
	return {
		get({ plugin, project, key }) {
			const found = select.get(plugin, project, key);
			return found === undefined ? undefined : row.parse(found).value;
		},
		set({ plugin, project, key }, value) {
			if (value === null) remove.run(plugin, project, key);
			else upsert.run(plugin, project, key, value);
		},
	};
};
