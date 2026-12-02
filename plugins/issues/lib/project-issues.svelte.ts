import {
	gitIssuesProtocol,
	type IssueSummary,
	type IssueTrackerMatch,
} from "@yaa/contracts/issue-tracker";
import type { Disposable, ResultOut } from "@yaa/contracts/protocol";
import type {
	ProjectPanelContext,
	ProjectSnapshot,
	TypedCacheSnapshot,
} from "@yaa/plugin-api/ui";
import { type Absence, absenceOf } from "../absence.ts";
import { type IssueFilter, matchesIssue, worktreeOfIssue } from "../issues.ts";

type IssueState = "open" | "closed";
type Listed = ResultOut<typeof gitIssuesProtocol, "issues.list">;

// The project's issues of the chosen tracker, from core's shared cache, with
// what to do about each: open the worktree that has it, or start one.
export const createProjectIssues = (panel: ProjectPanelContext) => {
	let match = $state.raw<IssueTrackerMatch | undefined | null>(null);
	let snapshot = $state.raw<TypedCacheSnapshot<Listed>>();
	let project = $state.raw<ProjectSnapshot>();
	let state = $state<IssueState>("open");
	let filter = $state<IssueFilter>({ query: "" });
	let problem = $state<string>();
	let watching: (Disposable & { refresh(): Promise<void> }) | undefined;

	// Reads the list of the chosen state again, from the tracker now chosen.
	const watch = () => {
		watching?.dispose();
		watching = undefined;
		snapshot = undefined;
		if (!match) return;
		watching = panel.connectors.watch(
			{
				connector: match.connector,
				repository: match.repo.fullPath,
				resource: `issues/${state}`,
				protocol: gitIssuesProtocol,
				method: "issues.list",
				params: { repo: match.repo, state },
				priority: "active",
			},
			(next) => {
				snapshot = next;
			},
		);
	};
	panel.connectors.watchIssueTracker(panel.project.id, (found) => {
		match = found;
		watch();
	});
	panel.project.watch((next) => {
		project = next;
	});

	const issues = $derived(snapshot?.data?.issues ?? []);
	const rows = $derived(
		issues
			.filter((issue) => matchesIssue(issue, filter))
			.map((issue) => ({
				issue,
				worktree: match
					? worktreeOfIssue(
							project?.project.worktrees ?? [],
							match.connector,
							issue.key,
						)
					: undefined,
			})),
	);
	const absence = $derived<Absence | undefined>(absenceOf(match, snapshot));

	let list: HTMLElement | undefined;
	const buttons = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("[data-action] button") ??
			[]),
	];
	const focusRow = (index: number) =>
		buttons()[Math.min(Math.max(index, 0), buttons().length - 1)]?.focus({
			focusVisible: true,
		});
	const focused = () =>
		buttons().findIndex((button) => button === document.activeElement);
	panel.list({
		next: () => focusRow(focused() + 1),
		previous: () => focusRow(focused() - 1),
		enabled: () => !(document.activeElement instanceof HTMLInputElement),
	});
	panel.commands.register("issues.list.refresh", () => {
		watching?.refresh().catch((reason: unknown) => {
			problem = reason instanceof Error ? reason.message : String(reason);
		});
	});

	return {
		get state() {
			return state;
		},
		setState(next: string) {
			state = next === "closed" ? "closed" : "open";
			watch();
		},
		get filter() {
			return filter;
		},
		set query(text: string) {
			filter = { ...filter, query: text };
		},
		// Narrows to what a row's label, assignee or author names; the same
		// again, or `clear`, takes it off.
		toggle(facet: "label" | "assignee" | "author", value: string) {
			filter = {
				...filter,
				[facet]: filter[facet] === value ? undefined : value,
			};
		},
		clear(facet: "label" | "assignee" | "author") {
			filter = { ...filter, [facet]: undefined };
		},
		get rows() {
			return rows;
		},
		// The host's totals, which the list's 50 rows may be less than.
		get counts() {
			return snapshot?.data?.counts;
		},
		get absence() {
			return absence;
		},
		get problem() {
			return problem;
		},
		act({
			issue,
			worktree,
		}: {
			issue: IssueSummary;
			worktree?: { id: string } | undefined;
		}) {
			if (worktree === undefined) {
				panel.project.createWorktreeFromIssue(issue);
			} else {
				panel.project.openWorktree(worktree.id);
			}
		},
		choose: () => panel.project.chooseConnectors(),
		signIn: () => panel.openSettings("connectors"),
		attachList: (element: HTMLElement) => {
			list = element;
			return () => {
				list = undefined;
			};
		},
	};
};
