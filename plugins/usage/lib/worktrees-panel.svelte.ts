import {
	badgesByBranch,
	type RequestBadge,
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

	// The row's change request; a worktree that is gone has none to show.
	const requestOf = ({ branch, kind }: WorktreeOverviewRow) =>
		kind === "removed" ? undefined : requests.get(branch);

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
		attachList: (element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		},
	};
};
