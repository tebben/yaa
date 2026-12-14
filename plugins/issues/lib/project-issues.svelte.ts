import {
	gitIssuesProtocol,
	type IssueSummary,
	type IssueTrackerMatch,
} from "@yaa/contracts/issue-tracker";
import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import type { Disposable, ResultOut } from "@yaa/contracts/protocol";
import type {
	ProjectPanelContext,
	ProjectSnapshot,
	TypedCacheSnapshot,
} from "@yaa/plugin-api/ui";
import {
	type Absence,
	absenceOf,
	createFreshIssue,
	worktreeOfIssue,
} from "@yaa/ui";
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
	// What the project can choose while it has no tracker.
	let trackers = $state.raw<readonly PluginConnector[]>([]);
	panel.connectors.watchIssueTracker(panel.project.id, (found) => {
		match = found;
		watch();
		if (found !== undefined) return;
		panel.project.issueTrackers().then(
			(listed) => {
				trackers = listed;
			},
			(reason: unknown) => {
				problem = reason instanceof Error ? reason.message : String(reason);
			},
		);
	});
	panel.project.watch((next) => {
		project = next;
	});

	const fresh = createFreshIssue(panel.newIssue);
	const issues = $derived(snapshot?.data?.issues ?? []);
	const rows = $derived(
		issues
			.filter((issue) => matchesIssue(issue, filter))
			.map((issue) => ({
				issue,
				fresh: issue.key === fresh.key,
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
	// The row a context menu opened on, which its commands act on.
	let menuIssue: IssueSummary | undefined;
	const rowMenu = panel.contextMenu("issues.row", {
		open(event) {
			const key =
				event.target instanceof Element
					? event.target.closest<HTMLElement>("[data-issue]")?.dataset["issue"]
					: undefined;
			menuIssue = issues.find((issue) => issue.key === key);
		},
		close() {
			menuIssue = undefined;
		},
	});
	panel.commands.register("issues.list.runWorkflow", () => {
		const issue = menuIssue;
		if (issue === undefined || !match) return;
		panel.workflows.start(panel.project.id, {
			kind: "issue",
			issue: {
				tracker: match.connector,
				key: issue.key,
				title: issue.title,
				url: issue.url,
			},
		});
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
		// A row's context menu: Run a workflow….
		rowMenu,
		newIssue: () => panel.newIssue.open(),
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
		get trackers() {
			return trackers;
		},
		chooseTracker: (connector: string) =>
			panel.project.chooseIssueTracker(connector),
		choose: () => panel.project.openSettings("tracker"),
		signIn: () => panel.project.openSettings("sign-in"),
	};
};
