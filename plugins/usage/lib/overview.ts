import type { Project, WorktreeRequest } from "@yaa/contracts/projects";
import type { ProjectWorktreeUsage } from "@yaa/contracts/usage-protocol";
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import {
	figuresOf,
	totalTokens,
	totalUsage,
	type UsageFigures,
} from "./figures.ts";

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

// What a row's state dot says on hover.
export const statusLabel = (row: WorktreeOverviewRow): string =>
	row.state !== undefined
		? stateLabels[row.state]
		: row.kind === "archived"
			? "Archived"
			: "Removed";

export type WorktreeRowKind = "open" | "archived" | "removed";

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
	// What the details show; the folder is undefined for a removed worktree.
	entry: ProjectWorktreeUsage | undefined;
	path: string | undefined;
	// The latest request core kept for its branch.
	request: WorktreeRequest | undefined;
};

// Figures of one model of one provider.
export type ModelFigures = UsageFigures & {
	provider: string;
	model: string | null;
};

// The costliest first; models without a price follow by their tokens.
export const heaviestFirst = (a: ModelFigures, b: ModelFigures): number =>
	(b.cost ?? -1) - (a.cost ?? -1) ||
	(b.tokens ? totalTokens(b.tokens) : 0) -
		(a.tokens ? totalTokens(a.tokens) : 0) ||
	a.provider.localeCompare(b.provider) ||
	(a.model ?? "").localeCompare(b.model ?? "");

// Totals by provider and model across all worktrees in the range.
export const groupByModel = (
	worktrees: readonly ProjectWorktreeUsage[],
): ModelFigures[] => {
	const byKey = new Map<
		string,
		{ provider: string; model: string | null; parts: UsageFigures[] }
	>();
	for (const worktree of worktrees) {
		for (const group of worktree.groups) {
			const key = JSON.stringify([group.provider, group.model]);
			const existing = byKey.get(key);
			if (existing === undefined) {
				byKey.set(key, {
					provider: group.provider,
					model: group.model,
					parts: [figuresOf(group)],
				});
			} else {
				existing.parts.push(figuresOf(group));
			}
		}
	}
	return [...byKey.values()]
		.map(({ provider, model, parts }) => ({
			provider,
			model,
			...totalUsage(parts),
		}))
		.sort(heaviestFirst);
};

// Every worktree of the project — open, archived and removed with usage in the
// range — ordered open first, then the archived and removed together, with
// newest activity first inside each of the two.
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
		const kind: WorktreeRowKind = worktree.archived ? "archived" : "open";
		return {
			order,
			row: {
				id: worktree.id,
				branch: worktree.branch,
				issue: worktree.issue?.key,
				main: worktree.index === 0,
				kind,
				state: worktree.archived ? undefined : (states[worktree.id] ?? "idle"),
				lastEnded: found?.lastEnded,
				usage: found && totalUsage(found.groups.map(figuresOf)),
				entry: found,
				path: worktree.path,
				request: worktree.request,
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
				usage: totalUsage(entry.groups.map(figuresOf)),
				entry,
				path: undefined,
				request: entry.request ?? undefined,
			} satisfies WorktreeOverviewRow,
		}));

	return [...listed, ...removed]
		.sort((a, b) => {
			const open =
				Number(b.row.kind === "open") - Number(a.row.kind === "open");
			if (open !== 0) return open;
			const aEnd = a.row.lastEnded ?? -1;
			const bEnd = b.row.lastEnded ?? -1;
			if (aEnd !== bEnd) return bEnd - aEnd;
			return a.order - b.order;
		})
		.map(({ row }) => row);
};
