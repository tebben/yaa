import { errorMessage } from "@yaa/contracts/errors";
import type { IssueTrackerMatch } from "@yaa/contracts/issue-tracker";
import { type JiraUser, jiraProtocol } from "@yaa/contracts/jira";
import type { Disposable, ResultOut } from "@yaa/contracts/protocol";
import type { CheckoutContext, TypedCacheSnapshot } from "@yaa/plugin-api/ui";
import { type Absence, absenceOf } from "@yaa/ui";

type Read = ResultOut<typeof jiraProtocol, "issues.get">;

// How long a pause in typing a name is before Jira is asked who it is.
const SEARCH_DELAY = 250;

// One Jira ticket, read from core's shared cache, and what can be done to it:
// comment, move it to a status the workflow allows, assign it, change its
// title and its priority (docs/spec/04-connectors.md). The worktree's ticket
// panel and the overview's details show it; `dispose` stops reading it.
export const createTicket = (
	context: CheckoutContext,
	project: string,
	key: string | undefined,
) => {
	let match = $state.raw<IssueTrackerMatch | undefined | null>(null);
	let snapshot = $state.raw<TypedCacheSnapshot<Read>>();
	let busy = $state(false);
	let problem = $state<string>();
	let comment = $state("");
	let assigning = $state(false);
	let query = $state("");
	let users = $state.raw<readonly JiraUser[]>([]);
	let editing = $state(false);
	let title = $state("");
	let priorities = $state.raw<readonly string[]>();
	let searching: ReturnType<typeof setTimeout> | undefined;
	let watching: (Disposable & { refresh(): Promise<void> }) | undefined;

	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};

	const tracking = context.connectors.watchIssueTracker(project, (found) => {
		match = found;
		watching?.dispose();
		watching = undefined;
		snapshot = undefined;
		if (!found || key === undefined) return;
		watching = context.connectors.watch(
			{
				connector: found.connector,
				repository: found.repo.fullPath,
				resource: `ticket/${key}`,
				protocol: jiraProtocol,
				method: "issues.get",
				params: { repo: found.repo, key },
				priority: "active",
			},
			(next) => {
				snapshot = next;
			},
		);
	});

	const ticket = $derived(snapshot?.data?.issue);
	const absence = $derived<Absence | undefined>(
		key === undefined ? { kind: "no-issue" } : absenceOf(match, snapshot),
	);

	const client = (found: IssueTrackerMatch) =>
		context.connectors.client(found.connector, jiraProtocol);

	// A change at Jira, then the cache's entries of the site read anew, so
	// every view of the ticket and the overview show it.
	const change = async (
		action: (found: IssueTrackerMatch, key: string) => Promise<void>,
	) => {
		if (busy || !match || !ticket) return;
		busy = true;
		problem = undefined;
		try {
			await action(match, ticket.key);
			await context.connectors.invalidate(match.connector, match.repo.fullPath);
		} catch (reason) {
			fail(reason);
		} finally {
			busy = false;
		}
	};

	const postComment = () =>
		change(async (found, key) => {
			if (comment.trim() === "") return;
			await client(found).request("jira.comment", {
				key,
				body: comment.trim(),
			});
			comment = "";
		});
	const moveTo = (transitionId: string) =>
		change(async (found, key) => {
			await client(found).request("jira.transition", { key, transitionId });
		});
	const assign = (accountId: string | null) =>
		change(async (found, key) => {
			await client(found).request("jira.assign", { key, accountId });
			assigning = false;
		});
	const edit = (fields: { title?: string; priority?: string }) =>
		change(async (found, key) => {
			await client(found).request("jira.edit", { key, ...fields });
			editing = false;
		});
	const search = (text: string) => {
		query = text;
		clearTimeout(searching);
		if (text.trim() === "" || !match || !ticket) {
			users = [];
			return;
		}
		const { connector } = match;
		const projectKey = ticket.key.split("-")[0];
		searching = setTimeout(() => {
			context.connectors
				.client(connector, jiraProtocol)
				.request("jira.searchUsers", {
					query: text.trim(),
					...(projectKey === undefined ? {} : { projectKey }),
				})
				.then(({ users: found }) => {
					if (query === text) users = found;
				}, fail);
		}, SEARCH_DELAY);
	};
	// The priorities the ticket's screen allows, read when the picker first
	// opens; undefined until then.
	const loadPriorities = () => {
		if (!match || !ticket || priorities !== undefined) return;
		client(match)
			.request("jira.priorities", { key: ticket.key })
			.then((result) => {
				priorities = result.priorities;
			}, fail);
	};

	return {
		get ticket() {
			return ticket;
		},
		get absence() {
			return absence;
		},
		get busy() {
			return busy;
		},
		get problem() {
			return problem;
		},
		get comment() {
			return comment;
		},
		set comment(text: string) {
			comment = text;
		},
		get assigning() {
			return assigning;
		},
		get query() {
			return query;
		},
		get users() {
			return users;
		},
		get editing() {
			return editing;
		},
		get title() {
			return title;
		},
		set title(text: string) {
			title = text;
		},
		get priorities() {
			return priorities;
		},
		startAssign() {
			query = "";
			users = [];
			assigning = true;
		},
		cancelAssign() {
			clearTimeout(searching);
			assigning = false;
		},
		startEdit() {
			if (!ticket) return;
			title = ticket.title;
			editing = true;
		},
		cancelEdit() {
			editing = false;
		},
		saveTitle: () => void edit({ title: title.trim() }),
		setPriority: (priority: string) => void edit({ priority }),
		loadPriorities,
		search,
		assign: (accountId: string | null) => void assign(accountId),
		moveTo: (transitionId: string) => void moveTo(transitionId),
		postComment: () => void postComment(),
		open() {
			if (ticket) window.open(ticket.url);
		},
		refresh() {
			watching?.refresh().catch(fail);
		},
		fail,
		clearProblem() {
			problem = undefined;
		},
		signIn: () => context.openSettings("connectors"),
		dispose() {
			clearTimeout(searching);
			tracking.dispose();
			watching?.dispose();
		},
	};
};

export type Ticket = ReturnType<typeof createTicket>;
