import type { Command } from "../commands/index.ts";
import type { LeaderMenuController } from "./leader-menu.svelte.ts";

// The open menu's own keys.
const inMenu = () => "leader" as const;

export const leaderCommands = (menu: LeaderMenuController): Command[] => [
	{
		id: "leader.open",
		title: "Show leader menu",
		category: "View",
		run: menu.show,
	},
	{ id: "leader.close", layer: inMenu, run: menu.close },
	{ id: "leader.back", layer: inMenu, run: menu.back },
	{ id: "leader.scrollDown", layer: inMenu, run: () => menu.scroll(1) },
	{ id: "leader.scrollUp", layer: inMenu, run: () => menu.scroll(-1) },
];
