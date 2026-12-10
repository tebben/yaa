import ArrowLeftRight from "@lucide/svelte/icons/arrow-left-right";
import type { Command } from "../commands/index.ts";
import {
	NUMBERED,
	rowKey,
	type SwitcherController,
} from "./switcher.svelte.ts";

// The open switcher's own keys.
const inSwitcher = () => "switcher" as const;

// The commands that open the switchers, and those of the open one
// (docs/spec/02-worktrees.md).
export const switcherCommands = (switcher: SwitcherController): Command[] => [
	{
		id: "worktree.switch",
		title: "Switch worktree",
		category: "Worktree",
		icon: ArrowLeftRight,
		run: () => switcher.show("worktree"),
	},
	{
		id: "project.switch",
		title: "Open project overview",
		category: "Project",
		icon: ArrowLeftRight,
		run: () => switcher.show("project"),
	},
	{ id: "switcher.back", layer: inSwitcher, run: switcher.back },
	{ id: "switcher.run", layer: inSwitcher, run: switcher.runSelected },
	{ id: "switcher.toggleMode", layer: inSwitcher, run: switcher.toggleMode },
	{
		id: "switcher.worktrees",
		layer: inSwitcher,
		run: () => switcher.toggle("worktree"),
	},
	{
		id: "switcher.overviews",
		layer: inSwitcher,
		run: () => switcher.toggle("project"),
	},
	{
		id: "switcher.filter",
		layer: inSwitcher,
		enabled: () => !switcher.filtering,
		run: switcher.showFilter,
	},
	{
		id: "switcher.dismiss",
		layer: inSwitcher,
		enabled: () => !switcher.filtering && switcher.canDismissSelected,
		run: switcher.dismissSelected,
	},
	...Array.from({ length: NUMBERED }, (_, index): Command => {
		const key = rowKey(index) ?? String(index + 1);
		return {
			id: `switcher.open.${key}`,
			layer: inSwitcher,
			enabled: () => !switcher.filtering,
			run: () => switcher.openRow(index),
		};
	}),
];
