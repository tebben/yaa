import type { Project } from "@yaa/contracts/projects";
import type {
	ProjectWorktreeUsage,
	UsageGroup,
} from "@yaa/contracts/usage-protocol";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import { totalUsage, type UsageFigures } from "./figures.ts";

export type RangeKey = "7d" | "30d" | "all";

export const RANGE_OPTIONS: readonly { value: RangeKey; label: string }[] = [
	{ value: "7d", label: "7 days" },
	{ value: "30d", label: "30 days" },
	{ value: "all", label: "All time" },
];

export const parseRange = (stored: unknown): RangeKey =>
	stored === "30d" || stored === "all" ? stored : "7d";

export const rangeDays = (range: RangeKey): number | null =>
	range === "7d" ? 7 : range === "30d" ? 30 : null;

export const stateLabels: Record<WorktreeState, string> = {
	attention: "Needs attention",
	error: "Error",
	running: "Running",
	unread: "Unread reply",
	done: "Ready to finish",
	idle: "Idle",
};

export type WorktreeRowKind = "open" | "settled" | "removed";

export type WorktreeOverviewRow = {
	id: string;
	branch: string;
	// The key of the issue the worktree was started from.
	issue: string | undefined;
	main: boolean;
	kind: WorktreeRowKind;
	state: WorktreeState | undefined;
	lastEnded: number | undefined;
	usage: UsageFigures | undefined;
};

const tierOrder: Record<WorktreeRowKind, number> = {
	open: 0,
	settled: 1,
	removed: 2,
};

// Totals by provider and model across all worktrees in the range, the most
// agent time first.
export const groupByModel = (
	worktrees: readonly ProjectWorktreeUsage[],
): UsageGroup[] => {
	const byKey = new Map<
		string,
		{ provider: string; model: string | null; parts: UsageGroup[] }
	>();
	for (const worktree of worktrees) {
		for (const group of worktree.groups) {
			const key = JSON.stringify([group.provider, group.model]);
			const existing = byKey.get(key);
			if (existing === undefined) {
				byKey.set(key, {
					provider: group.provider,
					model: group.model,
					parts: [group],
				});
			} else {
				existing.parts.push(group);
			}
		}
	}
	return [...byKey.values()]
		.map(({ provider, model, parts }) => ({
			provider,
			model,
			...totalUsage(parts),
		}))
		.sort(
			(a, b) =>
				b.agentTime - a.agentTime ||
				a.provider.localeCompare(b.provider) ||
				(a.model ?? "").localeCompare(b.model ?? ""),
		);
};

// Every worktree of the project — open, settled and removed with usage in the
// range — ordered open first, then settled, then removed, with newest
// activity first inside each group.
export const worktreeRows = (
	project: Project,
	states: Readonly<Partial<Record<string, WorktreeState>>>,
	usage: readonly ProjectWorktreeUsage[],
): WorktreeOverviewRow[] => {
	const usageByWorktree = new Map(
		usage.map((entry) => [entry.worktree, entry] as const),
	);
	const listedIds = new Set(project.worktrees.map(({ id }) => id));
	const listed = project.worktrees.map((worktree, order) => {
		const found = usageByWorktree.get(worktree.id);
		const kind: WorktreeRowKind = worktree.settled ? "settled" : "open";
		return {
			order,
			row: {
				id: worktree.id,
				branch: worktree.branch,
				issue: worktree.issue?.key,
				main: worktree.index === 0,
				kind,
				state: worktree.settled ? undefined : (states[worktree.id] ?? "idle"),
				lastEnded: found?.lastEnded,
				usage: found && totalUsage(found.groups),
			} satisfies WorktreeOverviewRow,
		};
	});
	const removed = usage
		.filter((entry) => !listedIds.has(entry.worktree))
		.map((entry, index) => ({
			order: project.worktrees.length + index,
			row: {
				id: entry.worktree,
				branch: entry.branch,
				issue: undefined,
				main: false,
				kind: "removed" as const,
				state: undefined,
				lastEnded: entry.lastEnded,
				usage: totalUsage(entry.groups),
			} satisfies WorktreeOverviewRow,
		}));

	return [...listed, ...removed]
		.sort((a, b) => {
			const tier = tierOrder[a.row.kind] - tierOrder[b.row.kind];
			if (tier !== 0) return tier;
			const aEnd = a.row.lastEnded ?? -1;
			const bEnd = b.row.lastEnded ?? -1;
			if (aEnd !== bEnd) return bEnd - aEnd;
			return a.order - b.order;
		})
		.map(({ row }) => row);
};
