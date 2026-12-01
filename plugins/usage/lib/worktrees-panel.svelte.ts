import type { ProjectPanelContext, ProjectSnapshot } from "@yaa/plugin-api/ui";
import { totalUsage } from "./figures.ts";
import { worktreeRows } from "./overview.ts";
import { createProjectUsageState } from "./project-usage-state.svelte.ts";

export const createWorktreesPanel = (panel: ProjectPanelContext) => {
	let snapshot = $state.raw<ProjectSnapshot>();
	panel.project.watch((next) => {
		snapshot = next;
	});
	const usage = createProjectUsageState(panel, "worktreesRange");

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
		open: panel.project.openWorktree,
		attachList: (element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		},
	};
};
