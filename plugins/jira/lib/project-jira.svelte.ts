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
import { type Absence, absenceOf, worktreeOfIssue } from "@yaa/ui";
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
	let view = $state<View>("list");
	let filter = $state<TicketFilter>({ query: "" });
	let hidden = $state.raw<ReadonlySet<string> | undefined>();
	let problem = $state<string>();
	let watching: (Disposable & { refresh(): Promise<void> }) | undefined;

	const fail = (reason: unknown) => {
		problem = reason instanceof Error ? reason.message : String(reason);
	};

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
		if (!found) {
			watch();
			return;
		}
		panel.connectors.projectConfig(panel.project.id).then((config) => {
			scope = scopeOf(config.config, found.connector);
			watch();
		}, fail);
	});
	panel.project.watch((next) => {
		project = next;
	});
	panel.storage.get(VIEW_KEY).then((saved) => {
		if (saved === "board") view = "board";
	}, fail);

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

	// List keys move between the tickets themselves, never onto their
	// worktree buttons, so Enter opens the details and starts nothing.
	let root: HTMLElement | undefined;
	const buttons = () => [
		...(root?.querySelectorAll<HTMLButtonElement>("[data-row]") ?? []),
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
	panel.commands.register("jira.list.refresh", () => {
		watching?.refresh().catch(fail);
	});

	return {
		get view() {
			return view;
		},
		setView(next: string) {
			view = next === "board" ? "board" : "list";
			panel.storage.set(VIEW_KEY, view).catch(fail);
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
					})),
				}));
		},
		get unscoped() {
			return unscoped;
		},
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
		choose: () => panel.project.chooseConnectors(),
		signIn: () => panel.openSettings("connectors"),
		attach: (element: HTMLElement) => {
			root = element;
			return () => {
				root = undefined;
			};
		},
	};
};
