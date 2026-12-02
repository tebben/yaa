import { errorMessage } from "@yaa/contracts/errors";
import type { IssueTrackerMatch } from "@yaa/contracts/issue-tracker";
import { type JiraUser, jiraProtocol } from "@yaa/contracts/jira";
import type { Disposable, ResultOut } from "@yaa/contracts/protocol";
import type { PanelContext, TypedCacheSnapshot } from "@yaa/plugin-api/ui";
import { type Absence, absenceOf } from "@yaa/ui";

type Read = ResultOut<typeof jiraProtocol, "issues.get">;

// How long a pause in typing a name is before Jira is asked who it is.
const SEARCH_DELAY = 250;

// The ticket the worktree was started from, and what can be done about it:
// send it to the chat, comment, move it to another status the workflow
// allows, and assign it (docs/spec/04-connectors.md).
export const createTicketPanel = (panel: PanelContext) => {
	const ref = panel.worktree.issue;
	let match = $state.raw<IssueTrackerMatch | undefined | null>(null);
	let snapshot = $state.raw<TypedCacheSnapshot<Read>>();
	let busy = $state(false);
	let problem = $state<string>();
	let sent = $state(false);
	let chat: string | undefined;
	let comment = $state("");
	let assigning = $state(false);
	let query = $state("");
	let users = $state.raw<readonly JiraUser[]>([]);
	let searching: ReturnType<typeof setTimeout> | undefined;
	let watching: (Disposable & { refresh(): Promise<void> }) | undefined;

	const fail = (reason: unknown) => {
		problem = errorMessage(reason);
	};
	panel.agents.watchActive((sessionId) => {
		chat = sessionId;
	}, fail);

	panel.connectors.watchIssueTracker(panel.project.id, (found) => {
		match = found;
		watching?.dispose();
		watching = undefined;
		snapshot = undefined;
		if (!found || ref === undefined) return;
		watching = panel.connectors.watch(
			{
				connector: found.connector,
				repository: found.repo.fullPath,
				resource: `ticket/${ref.key}`,
				protocol: jiraProtocol,
				method: "issues.get",
				params: { repo: found.repo, key: ref.key },
				priority: "active",
			},
			(next) => {
				snapshot = next;
			},
		);
	});

	const ticket = $derived(snapshot?.data?.issue);
	const absence = $derived<Absence | undefined>(
		ref === undefined ? { kind: "no-issue" } : absenceOf(match, snapshot),
	);

	// A change at Jira, then the cache's entries of the site read anew, so the
	// panel and the overview show it.
	const change = async (
		action: (found: IssueTrackerMatch) => Promise<void>,
	) => {
		if (busy || !match) return;
		busy = true;
		problem = undefined;
		try {
			await action(match);
			await panel.connectors.invalidate(match.connector, match.repo.fullPath);
		} catch (reason) {
			fail(reason);
		} finally {
			busy = false;
		}
	};
	const client = (found: IssueTrackerMatch) =>
		panel.connectors.client(found.connector, jiraProtocol);

	const send = async () => {
		if (!ticket) return;
		if (chat === undefined) {
			problem = "Start a chat to send the ticket to an agent";
			return;
		}
		problem = undefined;
		try {
			await panel.agents.prompt(chat, "Work on this ticket.", [
				{
					type: "issue",
					key: ticket.key,
					title: ticket.title,
					description: ticket.description,
					url: ticket.url,
				},
			]);
			sent = true;
		} catch (reason) {
			fail(reason);
		}
	};
	const postComment = () =>
		change(async (found) => {
			if (!ticket || comment.trim() === "") return;
			await client(found).request("jira.comment", {
				key: ticket.key,
				body: comment.trim(),
			});
			comment = "";
		});
	const moveTo = (transitionId: string) =>
		change(async (found) => {
			if (!ticket) return;
			await client(found).request("jira.transition", {
				key: ticket.key,
				transitionId,
			});
		});
	const assign = (accountId: string | null) =>
		change(async (found) => {
			if (!ticket) return;
			await client(found).request("jira.assign", {
				key: ticket.key,
				accountId,
			});
			assigning = false;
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
			panel.connectors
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
	const refresh = () => {
		watching?.refresh().catch(fail);
	};
	const open = () => {
		if (ticket) window.open(ticket.url);
	};

	const commands: Record<string, () => void> = {
		"jira.ticket.send": () => void send(),
		"jira.ticket.open": open,
		"jira.ticket.comment": () => void postComment(),
		"jira.ticket.refresh": refresh,
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}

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
		get sent() {
			return sent;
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
		startAssign() {
			query = "";
			users = [];
			assigning = true;
		},
		cancelAssign() {
			clearTimeout(searching);
			assigning = false;
		},
		search,
		assign,
		moveTo,
		send: () => void send(),
		postComment: () => void postComment(),
		open,
		shortcut: (command: string) => panel.commands.keysFor(command),
		signIn: () => panel.openSettings("connectors"),
	};
};
