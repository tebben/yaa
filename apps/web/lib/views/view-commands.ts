import type { Command } from "../commands/index.ts";
import type { ViewsController } from "./views.svelte.ts";

// How many views have a key of their own.
export const NUMBERED_VIEWS = 9;

type ViewCommandsOptions = {
	views: ViewsController;
	// The worktree whose grid is on screen, if one is.
	onScreen(): string | undefined;
};

// Showing a worktree's views, and the layout of the one on screen. A
// numbered command is named after the view at its place.
export const viewCommands = ({
	views,
	onScreen,
}: ViewCommandsOptions): Command[] => {
	const command = (
		id: string,
		title: string,
		run: (worktree: string) => void,
	): Command => ({
		id,
		title,
		category: "View",
		enabled: () => onScreen() !== undefined,
		run: () => {
			const worktree = onScreen();
			if (worktree !== undefined) run(worktree);
		},
	});
	const nameAt = (position: number) => {
		const worktree = onScreen();
		return worktree === undefined
			? undefined
			: views.of(worktree)[position]?.name;
	};
	return [
		...Array.from({ length: NUMBERED_VIEWS }, (_, position): Command => {
			const number = position + 1;
			return {
				...command(`view.show.${number}`, `Show view ${number}`, (worktree) =>
					views.showAt(worktree, position),
				),
				enabled: () => nameAt(position) !== undefined,
				label: () => nameAt(position),
			};
		}),
		command("view.back", "Show the previous view", views.back),
		command("layout.reset", "Reset view layout", views.reset),
	];
};
