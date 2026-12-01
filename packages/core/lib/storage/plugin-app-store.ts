import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";

// One app-wide value a plugin keeps outside any worktree.
export type PluginAppKey = { plugin: string; key: string };

// Plugins' app-wide values, persisted across restarts. A value is the
// plugin's own text, stored as is.
export type PluginAppStore = {
	get(at: PluginAppKey): string | undefined;
	// A null value removes the key.
	set(at: PluginAppKey, value: string | null): void;
};

const row = z.object({ value: z.string() });

export const createPluginAppStore = (db: DatabaseSync): PluginAppStore => {
	const where = "plugin = ? AND key = ?";
	const select = db.prepare(
		`SELECT value FROM plugin_app_storage WHERE ${where}`,
	);
	const remove = db.prepare(`DELETE FROM plugin_app_storage WHERE ${where}`);
	const upsert = db.prepare(
		`INSERT INTO plugin_app_storage (plugin, key, value) VALUES (?, ?, ?)
		ON CONFLICT (plugin, key) DO UPDATE SET value = excluded.value`,
	);
	return {
		get({ plugin, key }) {
			const found = select.get(plugin, key);
			return found === undefined ? undefined : row.parse(found).value;
		},
		set({ plugin, key }, value) {
			if (value === null) remove.run(plugin, key);
			else upsert.run(plugin, key, value);
		},
	};
};
