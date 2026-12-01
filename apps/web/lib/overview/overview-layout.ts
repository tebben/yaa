import type { DockColumn } from "@yaa/ui/dock";

// Default layout of a project's overview grid: Worktrees on the left, Usage
// above Git graph on the right (docs/spec/02-worktrees.md).
export const defaultOverviewColumns: readonly DockColumn[] = [
	{
		width: 65,
		panels: [{ kind: "usage.worktrees", height: 1 }],
	},
	{
		width: 35,
		panels: [
			{ kind: "usage", height: 45 },
			{ kind: "git.graph", height: 55 },
		],
	},
];
