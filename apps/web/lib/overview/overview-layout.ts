import type { DockColumn } from "@yaa/ui/dock";

// Default layout of a project's overview grid: Workflows above Worktrees on
// the left, Usage above Git graph on the right (docs/spec/02-worktrees.md).
export const defaultOverviewColumns: readonly DockColumn[] = [
	{
		width: 65,
		panels: [
			{ kind: "workflows", height: 50 },
			{ kind: "usage.worktrees", height: 50 },
		],
	},
	{
		width: 35,
		panels: [
			{ kind: "usage", height: 45 },
			{ kind: "git.graph", height: 55 },
		],
	},
];

// The default layout with the chosen issue tracker's panel under Worktrees.
export const overviewColumns = (
	trackerPanel: string | undefined,
): readonly DockColumn[] => {
	const [left, ...rest] = defaultOverviewColumns;
	if (trackerPanel === undefined || left === undefined) {
		return defaultOverviewColumns;
	}
	return [
		{
			...left,
			panels: [
				{ kind: "workflows", height: 40 },
				{ kind: "usage.worktrees", height: 30 },
				{ kind: trackerPanel, height: 30 },
			],
		},
		...rest,
	];
};
