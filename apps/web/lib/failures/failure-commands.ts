import type { Command } from "../commands/index.ts";

export const failureCommands = (show: () => void): Command[] => [
	{
		id: "failures.show",
		title: "Show recent failures",
		category: "App",
		run: show,
	},
];
