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
import { type Absence, absenceOf, worktreeOfIssue } from "@yaa/ui";
import { type IssueFacet, type IssueFilter, matchesIssue } from "../issues.ts";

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

	// The issue whose details are open, by key: they stay open when a change
	// made in them takes the issue off the list, such as closing it.
	let opened = $state<string>();
	const openedWorktree = $derived(
		opened === undefined || !match
			? undefined
			: worktreeOfIssue(
					project?.project.worktrees ?? [],
					match.connector,
					opened,
				),
	);

	// List keys move between the rows themselves, never onto their worktree
	// buttons, so Enter opens the details and starts nothing.
	let list: HTMLElement | undefined;
	const buttons = () => [
		...(list?.querySelectorAll<HTMLButtonElement>("[data-row]") ?? []),
	];
	const focusRow = (index: number) =>
		buttons()[Math.min(Math.max(index, 0), buttons().length - 1)]?.focus({
			focusVisible: true,
		});
	const focused = () =>
		buttons().findIndex((button) => button === document.activeElement);
	const act = ({
		issue,
		worktree,
	}: {
		issue: IssueSummary;
		worktree?: { id: string } | undefined;
	}) => {
		if (worktree === undefined) {
			panel.project.createWorktreeFromIssue(issue);
		} else {
			panel.project.openWorktree(worktree.id);
		}
	};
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
		// Narrows to what a row's label or assignee names; the same
		// again, or `clear`, takes it off.
		toggle(facet: IssueFacet, value: string) {
			filter = {
				...filter,
				[facet]: filter[facet] === value ? undefined : value,
			};
		},
		clear(facet: IssueFacet) {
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
		act,
		// The issue whose details are open, and its worktree if it has one.
		get opened() {
			return opened === undefined
				? undefined
				: { key: opened, worktree: openedWorktree };
		},
		open(key: string) {
			opened = key;
		},
		close() {
			opened = undefined;
		},
		// From the details: closes them, then starts or opens the worktree.
		actOnOpened(issue: IssueSummary) {
			const worktree = openedWorktree;
			opened = undefined;
			act({ issue, worktree });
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
