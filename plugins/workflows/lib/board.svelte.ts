import type { ProjectPanelContext } from "@yaa/plugin-api/ui";
import { createClock, createStoredValue } from "@yaa/ui";
import { isActive, needsYou, stageColumns, stateColumns } from "../runs.ts";
import { createRunFeed } from "./runs.svelte.ts";

// The command that shows a worktree's Run panel, run as the worktree opens.
const SHOW_RUN = "workflows.run.show";
const ALL = "all";

// The Workflows panel of a project's overview (docs/spec/10-workflows.md, In
// the project): a tab per workflow and All runs, each a board of columns.
export const createBoard = (panel: ProjectPanelContext) => {
	const feed = createRunFeed(panel.workflows, panel.project.id);
	const clock = createClock();
	let worktrees = $state.raw<ReadonlySet<string>>(new Set());
	const watching = panel.project.watch(({ project }) => {
		worktrees = new Set(
			project.worktrees.filter(({ archived }) => !archived).map(({ id }) => id),
		);
	});
	const tab = createStoredValue(panel.storage, "tab", {
		initial: ALL,
		parse: (stored) => (typeof stored === "string" ? stored : undefined),
		failed: feed.fail,
	});

	const workflows = $derived(
		feed.workflows.filter(
			({ errors, draft, offIn }) =>
				errors.length === 0 && !draft && !offIn.includes(panel.project.id),
		),
	);
	const shown = $derived(
		workflows.find(({ id }) => id === tab.value) ??
			(tab.value === ALL ? undefined : workflows[0]),
	);
	const tabs = $derived([
		...workflows.map(({ id, name }) => ({
			id,
			label: name,
			count: feed.runs.filter((run) => run.workflow.id === id && isActive(run))
				.length,
		})),
		{
			id: ALL,
			label: "All runs",
			count: feed.runs.filter(isActive).length,
		},
	]);
	const columns = $derived(
		shown === undefined
			? stateColumns(feed.runs, worktrees)
			: shown.stages.length > 0
				? stageColumns(shown, feed.runs, worktrees)
				: stateColumns(
						feed.runs.filter(({ workflow: { id } }) => id === shown.id),
						worktrees,
					),
	);
	const summary = $derived.by(() => {
		const waiting = feed.runs.filter(needsYou).length;
		const merge = columns.at(-1)?.runs.length ?? 0;
		return [
			waiting > 0 ? `${waiting} wait on you` : "",
			merge > 0 ? `${merge} yours to merge` : "",
		]
			.filter((part) => part !== "")
			.join(" · ");
	});

	return {
		feed,
		get now() {
			return clock.now;
		},
		get tabs() {
			return tabs;
		},
		get tab() {
			return shown?.id ?? ALL;
		},
		choose(id: string) {
			tab.value = id;
		},
		get columns() {
			return columns;
		},
		get summary() {
			return summary;
		},
		get hasWorkflows() {
			return feed.workflows.length > 0;
		},
		start: () => panel.workflows.start(panel.project.id),
		openWorktree(worktree: string) {
			panel.project.openWorktree(worktree, SHOW_RUN);
		},
		dispose() {
			feed.dispose();
			watching.dispose();
		},
	};
};

export type Board = ReturnType<typeof createBoard>;
