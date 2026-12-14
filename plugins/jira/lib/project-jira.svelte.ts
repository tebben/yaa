import type { IssueTrackerMatch } from "@yaa/contracts/issue-tracker";
import {
	type JiraIssueSummary,
	type JiraScope,
	jiraProtocol,
} from "@yaa/contracts/jira";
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
	createStoredValue,
	worktreeOfIssue,
} from "@yaa/ui";
import {
	assignees,
	type Facet,
	groupByStatus,
	isHidden,
	isScoped,
	matchesTicket,
	scopeOf,
	type TicketFilter,
	toggleStatus,
} from "../board.ts";

type StepState = "done" | "now" | "later";
type Setup = {
	steps: { label: string; state: StepState }[];
	target: string;
};
type Listed = ResultOut<typeof jiraProtocol, "jira.listIssues">;
export type View = "list" | "board";

const VIEW_KEY = "view";

// The project's Jira tickets its scope selects, from core's shared cache, as
// a list or a board, with what to do about each: open the worktree that has
// it, or start one (docs/spec/04-connectors.md).
export const createProjectJira = (panel: ProjectPanelContext) => {
	let match = $state.raw<IssueTrackerMatch | undefined | null>(null);
	// Undefined until the project's choices are read.
	let scope = $state.raw<JiraScope | undefined>();
	let snapshot = $state.raw<TypedCacheSnapshot<Listed>>();
	let project = $state.raw<ProjectSnapshot>();
	let filter = $state<TicketFilter>({ query: "" });
	let hidden = $state.raw<ReadonlySet<string> | undefined>();
	let problem = $state<string>();
	// Whether the tracker is signed in, once asked; asked again with each
	// tracker found.
	let signedIn = $state<boolean>();
	let watching: (Disposable & { refresh(): Promise<void> }) | undefined;

	const fail = (reason: unknown) => {
		problem = reason instanceof Error ? reason.message : String(reason);
	};
	const view = createStoredValue<View>(panel.storage, VIEW_KEY, {
		initial: "list",
		parse: (stored) =>
			stored === "list" || stored === "board" ? stored : undefined,
		failed: fail,
	});
	const fresh = createFreshIssue(panel.newIssue);

	// Reads the tickets again, from the tracker and scope now chosen.
	const watch = () => {
		watching?.dispose();
		watching = undefined;
		snapshot = undefined;
		if (!match || !scope || !isScoped(scope)) return;
		watching = panel.connectors.watch(
			{
				connector: match.connector,
				repository: match.repo.fullPath,
				resource: `tickets/${JSON.stringify(scope)}`,
				protocol: jiraProtocol,
				method: "jira.listIssues",
				params: scope,
				priority: "active",
			},
			(next) => {
				snapshot = next;
			},
		);
	};
	panel.connectors.watchIssueTracker(panel.project.id, (found) => {
		match = found;
		scope = undefined;
		signedIn = undefined;
		if (!found) {
			watch();
			return;
		}
		panel.connectors.status(found.connector).then((report) => {
			signedIn = report.state === "connected";
		}, fail);
		panel.connectors.projectConfig(panel.project.id).then((config) => {
			scope = scopeOf(config.config, found.connector);
			watch();
		}, fail);
	});
	panel.project.watch((next) => {
		project = next;
	});

	const tickets = $derived(snapshot?.data?.issues ?? []);
	const people = $derived(assignees(tickets));
	// What the text and the clicked facets leave, which the strip counts.
	const matching = $derived(
		tickets.filter((ticket) => matchesTicket(ticket, filter)),
	);
	const statuses = $derived(
		groupByStatus(matching).map((group) => ({
			...group,
			shown: !isHidden(group, hidden),
		})),
	);
	const worktreeOf = (ticket: JiraIssueSummary) =>
		match
			? worktreeOfIssue(
					project?.project.worktrees ?? [],
					match.connector,
					ticket.key,
				)
			: undefined;
	const unscoped = $derived(
		match !== null &&
			match !== undefined &&
			scope !== undefined &&
			!isScoped(scope),
	);
	// Nothing is missing while the scope waits to be read or selects nothing:
	// the first is a moment, the second has its own card.
	const absence = $derived<Absence | undefined>(
		unscoped
			? undefined
			: match && scope === undefined
				? { kind: "loading" }
				: absenceOf(match, snapshot),
	);

	const setup = $derived.by((): Setup | undefined => {
		// Without a scope nothing is read, so only the check tells.
		const signedOut = unscoped
			? signedIn === false
			: absence?.kind === "signed-out";
		if (!unscoped && !signedOut) return undefined;
		const signIn: StepState = signedOut
			? "now"
			: signedIn === undefined && unscoped
				? "later"
				: "done";
		return {
			steps: [
				{ label: "Issue tracker: Jira Cloud", state: "done" },
				{ label: "Sign in to Jira Cloud", state: signIn },
				{ label: "Choose Jira projects", state: unscoped ? "later" : "done" },
			],
			target: signedOut ? "sign-in" : "projectKeys",
		};
	});

	// The ticket whose details are open, by key: they stay open when a change
	// made in them takes the ticket out of view, such as a move to done.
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
		ticket,
		worktree,
	}: {
		ticket: JiraIssueSummary;
		worktree?: { id: string } | undefined;
	}) => {
		if (worktree === undefined) {
			panel.project.createWorktreeFromIssue(ticket);
		} else {
			panel.project.openWorktree(worktree.id);
		}
	};

	panel.commands.register("jira.list.refresh", () => {
		watching?.refresh().catch(fail);
	});

	return {
		get view() {
			return view.value;
		},
		setView(next: string) {
			view.value = next === "board" ? "board" : "list";
		},
		get filter() {
			return filter;
		},
		set query(text: string) {
			filter = { ...filter, query: text };
		},
		// Narrows to the assignee, type or sprint a ticket names; the same
		// again, or `clear`, takes it off.
		toggle(facet: Facet, value: string) {
			filter = {
				...filter,
				[facet]: filter[facet] === value ? undefined : value,
			};
		},
		// The assignee chosen from the list; "" is everyone.
		setAssignee(name: string) {
			filter = { ...filter, assignee: name === "" ? undefined : name };
		},
		clear(facet: Facet) {
			filter = { ...filter, [facet]: undefined };
		},
		// Who the scope's tickets are given to, for the assignee choice.
		get people() {
			return people;
		},
		get statuses() {
			return statuses;
		},
		toggleStatus(status: string) {
			hidden = toggleStatus(statuses, hidden, status);
		},
		// The statuses on show, with their tickets, and what to do about each.
		get columns() {
			return statuses
				.filter(({ shown }) => shown)
				.map((status) => ({
					...status,
					rows: status.tickets.map((ticket) => ({
						ticket,
						worktree: worktreeOf(ticket),
						fresh: ticket.key === fresh.key,
					})),
				}));
		},
		// What setting the panel up still takes, while it does: the steps,
		// and the row of the project's settings the first one left is at.
		get setup() {
			return setup;
		},
		get unscoped() {
			return unscoped;
		},
		newIssue: () => panel.newIssue.open(),
		get absence() {
			return absence;
		},
		get problem() {
			return problem;
		},
		act,
		// The ticket whose details are open, and its worktree if it has one.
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
		actOnOpened(ticket: JiraIssueSummary) {
			const worktree = openedWorktree;
			opened = undefined;
			act({ ticket, worktree });
		},
		// Shows the project's settings at the row `target` names.
		openSettings: (target: string) => panel.project.openSettings(target),
		signIn: () => panel.project.openSettings("sign-in"),
	};
};
