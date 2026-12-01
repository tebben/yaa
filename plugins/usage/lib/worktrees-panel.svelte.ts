import {
	badgesByBranch,
	type RequestBadge,
} from "@yaa/contracts/change-requests";
import type { ProjectPanelContext, ProjectSnapshot } from "@yaa/plugin-api/ui";
import { totalUsage } from "./figures.ts";
import { type WorktreeOverviewRow, worktreeRows } from "./overview.ts";
import { createProjectUsageState } from "./project-usage-state.svelte.ts";

export const createWorktreesPanel = (panel: ProjectPanelContext) => {
	let snapshot = $state.raw<ProjectSnapshot>();
	panel.project.watch((next) => {
		snapshot = next;
	});
	const usage = createProjectUsageState(panel, "worktreesRange");
	let requests = $state.raw<ReadonlyMap<string, RequestBadge>>(new Map());
	panel.connectors.watchRequests(panel.project.id, ({ snapshot }) => {
		requests = badgesByBranch(snapshot.data?.requests ?? []);
	});

	const rows = $derived(
		snapshot === undefined
			? []
			: worktreeRows(snapshot.project, snapshot.states, usage.worktrees),
	);
	const total = $derived(
		totalUsage(
			rows.flatMap((row) => (row.usage === undefined ? [] : [row.usage])),
		),
	);
	const hasUsage = $derived(rows.some((row) => row.usage !== undefined));
	const summary = $derived.by(() => {
		const open = rows.filter(({ kind }) => kind === "open").length;
		const settled = rows.filter(({ kind }) => kind === "settled").length;
		const removed = rows.filter(({ kind }) => kind === "removed").length;
		return [
			`${open} open`,
			...(settled > 0 ? [`${settled} settled`] : []),
			...(removed > 0 ? [`${removed} removed`] : []),
		].join(" · ");
	});

	let list: HTMLElement | undefined;
	const buttons = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("button[data-row]") ?? []),
	];
	const focused = () =>
		buttons().findIndex((button) => button === document.activeElement);
	const focusRow = (index: number) =>
		buttons()[Math.min(Math.max(index, 0), buttons().length - 1)]?.focus({
			focusVisible: true,
		});
	panel.list({
		next: () => focusRow(focused() + 1),
		previous: () => focusRow(focused() - 1),
	});

	return {
		get range() {
			return usage.range;
		},
		setRange: usage.setRange,
		get rows() {
			return rows;
		},
		get total() {
			return total;
		},
		get hasUsage() {
			return hasUsage;
		},
		get summary() {
			return summary;
		},
		get problem() {
			return usage.problem;
		},
		// The row's change request; a worktree that is gone has none to show.
		requestOf: ({ branch, kind }: WorktreeOverviewRow) =>
			kind === "removed" ? undefined : requests.get(branch),
		open: panel.project.openWorktree,
		attachList: (element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		},
	};
};
