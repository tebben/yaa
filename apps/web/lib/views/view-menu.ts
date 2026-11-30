import type { ViewActions } from "./view-actions.ts";

type ViewMenuOptions = {
	worktree: string;
	view: string;
	position: number;
	// How many views the project has.
	count: number;
	actions: ViewActions;
};

// What a view's menu in the header offers.
export const viewMenu = ({
	worktree,
	view,
	position,
	count,
	actions,
}: ViewMenuOptions) => [
	{ label: "Rename…", run: () => actions.rename(worktree, view) },
	{ label: "Duplicate", run: () => actions.duplicate(worktree, view) },
	{
		label: "Move left",
		disabled: position === 0,
		run: () => actions.move(worktree, view, position - 1),
	},
	{
		label: "Move right",
		disabled: position === count - 1,
		run: () => actions.move(worktree, view, position + 1),
	},
	{ label: "Reset layout", run: () => actions.reset(worktree, view) },
	// A project keeps at least one view.
	{
		label: "Delete view",
		disabled: count === 1,
		run: () => actions.remove(worktree, view),
	},
	{ label: "New view…", run: () => actions.create(worktree) },
];
