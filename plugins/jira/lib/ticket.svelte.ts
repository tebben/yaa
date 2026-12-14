import type { IssueTrackerMatch } from "@yaa/contracts/issue-tracker";
import { type JiraUser, jiraProtocol } from "@yaa/contracts/jira";
import type { ResultOut } from "@yaa/contracts/protocol";
import type { CheckoutContext } from "@yaa/plugin-api/ui";
import { createTrackedIssue } from "@yaa/ui";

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
	const tracked = createTrackedIssue<Read["issue"]>({
		connectors: context.connectors,
		project,
		key,
		watch: (found, key, listener) =>
			context.connectors.watch(
				{
					connector: found.connector,
					repository: found.repo.fullPath,
					resource: `ticket/${key}`,
					protocol: jiraProtocol,
					method: "issues.get",
					params: { repo: found.repo, key },
					priority: "active",
				},
				listener,
			),
	});
	let comment = $state("");
	let assigning = $state(false);
	let query = $state("");
	let users = $state.raw<readonly JiraUser[]>([]);
	let editing = $state(false);
	let title = $state("");
	let priorities = $state.raw<readonly string[]>();
	let searching: ReturnType<typeof setTimeout> | undefined;

	const ticket = $derived(tracked.issue);

	const client = (found: IssueTrackerMatch) =>
		context.connectors.client(found.connector, jiraProtocol);

	const postComment = () =>
		tracked.change(async (found, key) => {
			if (comment.trim() === "") return;
			await client(found).request("issues.comment", {
				key,
				body: comment.trim(),
			});
			comment = "";
		});
	const moveTo = (transitionId: string) =>
		tracked.change(async (found, key) => {
			await client(found).request("jira.transition", { key, transitionId });
		});
	const assign = (accountId: string | null) =>
		tracked.change(async (found, key) => {
			await client(found).request("jira.assign", { key, accountId });
			assigning = false;
		});
	const edit = (fields: { title?: string; priority?: string }) =>
		tracked.change(async (found, key) => {
			await client(found).request("jira.edit", { key, ...fields });
			editing = false;
		});
	const search = (text: string) => {
		query = text;
		clearTimeout(searching);
		const found = tracked.match;
		if (text.trim() === "" || !found || !ticket) {
			users = [];
			return;
		}
		const projectKey = ticket.key.split("-")[0];
		searching = setTimeout(() => {
			client(found)
				.request("jira.searchUsers", {
					query: text.trim(),
					...(projectKey === undefined ? {} : { projectKey }),
				})
				.then(({ users: matching }) => {
					if (query === text) users = matching;
				}, tracked.fail);
		}, SEARCH_DELAY);
	};
	// The priorities the ticket's screen allows, read when the picker first
	// opens; undefined until then.
	const loadPriorities = () => {
		const found = tracked.match;
		if (!found || !ticket || priorities !== undefined) return;
		client(found)
			.request("jira.priorities", { key: ticket.key })
			.then((result) => {
				priorities = result.priorities;
			}, tracked.fail);
	};

	return {
		get ticket() {
			return ticket;
		},
		get absence() {
			return tracked.absence;
		},
		get busy() {
			return tracked.busy;
		},
		get problem() {
			return tracked.problem;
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
		refresh: tracked.refresh,
		fail: tracked.fail,
		clearProblem: tracked.clearProblem,
		signIn: () => context.openSettings("connectors", "jira"),
		dispose() {
			clearTimeout(searching);
			tracked.dispose();
		},
	};
};

export type Ticket = ReturnType<typeof createTicket>;
