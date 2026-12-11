import {
	badgesByBranch,
	type RequestBadge,
	worktreeBadge,
} from "@yaa/contracts/change-requests";
import type { ProjectPanelContext, ProjectSnapshot } from "@yaa/plugin-api/ui";
import { worktreeDetails } from "./details.ts";
import { totalUsage } from "./figures.ts";
import { type WorktreeOverviewRow, worktreeRows } from "./overview.ts";
import { createProjectUsageState } from "./project-usage-state.svelte.ts";
import { createProviderTitles } from "./provider-titles.svelte.ts";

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

	// The row's change request: the host's, else the one core kept, which is
	// all a removed worktree has.
	const requestOf = (row: WorktreeOverviewRow) =>
		worktreeBadge(requests, row, row.kind === "removed");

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
	let selectedId = $state<string>();
	const selected = $derived(rows.find(({ id }) => id === selectedId));
	const providers = createProviderTitles(panel.providers);
	const details = $derived(
		selected === undefined
			? undefined
			: {
					row: selected,
					request: requestOf(selected),
					usage:
						selected.entry === undefined
							? undefined
							: worktreeDetails(selected.entry),
					providerTitle: providers.title,
				},
	);
	const hasUsage = $derived(rows.some((row) => row.usage !== undefined));
	const summary = $derived.by(() => {
		const open = rows.filter(({ kind }) => kind === "open").length;
		const archived = rows.filter(({ kind }) => kind === "archived").length;
		const removed = rows.filter(({ kind }) => kind === "removed").length;
		return [
			`${open} open`,
			...(archived > 0 ? [`${archived} archived`] : []),
			...(removed > 0 ? [`${removed} removed`] : []),
		].join(" · ");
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
			return usage.problem ?? providers.problem;
		},
		// The row whose details are open, with what they show.
		get details() {
			return details;
		},
		select: (id: string) => {
			selectedId = id;
		},
		close: () => {
			selectedId = undefined;
		},
		// Opens the worktree of the details, which then close.
		openSelected: () => {
			if (selected === undefined) return;
			panel.project.openWorktree(selected.id);
			selectedId = undefined;
		},
		requestOf,
	};
};
