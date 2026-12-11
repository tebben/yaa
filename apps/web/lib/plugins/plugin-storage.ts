import type { PluginStorage } from "@yaa/plugin-api/ui";
import type { CoreConnection } from "../core-connection.ts";

// The JSON values a plugin keeps app-wide, outside any worktree.
export const createPluginStorage = (
	client: CoreConnection["client"],
	plugin: string,
): PluginStorage => ({
	async get(key) {
		const { value } = await client.request("plugins.storageGet", {
			plugin,
			key,
		});
		return value === null ? undefined : JSON.parse(value);
	},
	async set(key, value) {
		await client.request("plugins.storageSet", {
			plugin,
			key,
			value: value === undefined ? null : JSON.stringify(value),
		});
	},
});
