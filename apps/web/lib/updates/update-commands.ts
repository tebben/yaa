import type { Command } from "../commands/index.ts";
import type { UpdatesController } from "./updates.svelte.ts";

export const updateCommands = (updates: UpdatesController): Command[] => [
	{
		id: "updates.check",
		title: "Check for updates",
		category: "App",
		run: updates.check,
	},
	{
		id: "updates.install",
		title: "Restart to update",
		category: "App",
		enabled: () => updates.ready,
		run: updates.install,
	},
	{
		id: "updates.download",
		title: "Download the new version",
		category: "App",
		enabled: () => updates.available,
		run: updates.download,
	},
];
