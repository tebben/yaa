import ArrowLeft from "@lucide/svelte/icons/arrow-left";
import ArrowRight from "@lucide/svelte/icons/arrow-right";
import type { Command } from "../commands/index.ts";
import type { NavigationController } from "./navigation.svelte.ts";

// Jump-list commands for mouse back/forward buttons, Ctrl+O / Ctrl+I and the
// command palette (docs/spec/01-ui-layout-theming.md).
export const navigationCommands = (
	navigation: NavigationController,
): Command[] => [
	{
		id: "navigation.back",
		title: "Go back",
		category: "View",
		icon: ArrowLeft,
		run: navigation.back,
	},
	{
		id: "navigation.forward",
		title: "Go forward",
		category: "View",
		icon: ArrowRight,
		run: navigation.forward,
	},
];
