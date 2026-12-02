import { errorMessage } from "@yaa/contracts/errors";
import {
	gitIssuesProtocol,
	type IssueTrackerMatch,
} from "@yaa/contracts/issue-tracker";
import type { Disposable, ResultOut } from "@yaa/contracts/protocol";
import type { PanelContext, TypedCacheSnapshot } from "@yaa/plugin-api/ui";
import { type Absence, absenceOf } from "../absence.ts";
import { isClosed } from "../issues.ts";

type Read = ResultOut<typeof gitIssuesProtocol, "issues.get">;

// The issue the worktree was started from, and what can be done about it:
// send it to the chat, comment, close or reopen, assign, and edit it
// (docs/spec/04-connectors.md).
export const createIssuePanel = (panel: PanelContext) => {
	const ref = panel.worktree.issue;
	let match = $state.raw<IssueTrackerMatch | undefined | null>(null);
	let snapshot = $state.raw<TypedCacheSnapshot<Read>>();
	let busy = $state(false);
	let problem = $state<string>();
	let sent = $state(false);
	let chat: string | undefined;
	let editing = $state(false);
	let assigning = $state(false);
	let title = $state("");
	let description = $state("");
	let assignee = $state("");
	let comment = $state("");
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
				resource: `issue/${ref.key}`,
				protocol: gitIssuesProtocol,
				method: "issues.get",
				params: { repo: found.repo, key: ref.key },
				priority: "active",
			},
			(next) => {
				snapshot = next;
			},
		);
	});

	const issue = $derived(snapshot?.data?.issue);
	const absence = $derived<Absence | undefined>(
		ref === undefined ? { kind: "no-issue" } : absenceOf(match, snapshot),
	);
	const closed = $derived(issue !== undefined && isClosed(issue));

	// A change at the tracker, then the cache's entries of the repository read
	// anew, so the panel and the overview show it.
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
		panel.connectors.client(found.connector, gitIssuesProtocol);

	const send = async () => {
		if (!issue) return;
		if (chat === undefined) {
			problem = "Start a chat to send the issue to an agent";
			return;
		}
		problem = undefined;
		try {
			await panel.agents.prompt(chat, "Work on this issue.", [
				{
					type: "issue",
					key: issue.key,
					title: issue.title,
					description: issue.description,
					url: issue.url,
				},
			]);
			sent = true;
		} catch (reason) {
			fail(reason);
		}
	};
	const toggle = () =>
		change(async (found) => {
			if (!issue) return;
			await client(found).request("issues.setState", {
				repo: found.repo,
				key: issue.key,
				state: closed ? "open" : "closed",
			});
		});
	const postComment = () =>
		change(async (found) => {
			if (!issue || comment.trim() === "") return;
			await client(found).request("issues.comment", {
				repo: found.repo,
				key: issue.key,
				body: comment.trim(),
			});
			comment = "";
		});
	const save = () =>
		change(async (found) => {
			if (!issue) return;
			await client(found).request("issues.edit", {
				repo: found.repo,
				key: issue.key,
				title: title.trim(),
				description,
			});
			editing = false;
		});
	const assign = (to: string | null) =>
		change(async (found) => {
			if (!issue) return;
			await client(found).request("issues.assign", {
				repo: found.repo,
				key: issue.key,
				assignee: to,
			});
			assigning = false;
		});
	const refresh = () => {
		watching?.refresh().catch(fail);
	};
	const open = () => {
		if (issue) window.open(issue.url);
	};

	const commands: Record<string, () => void> = {
		"issues.issue.send": () => void send(),
		"issues.issue.open": open,
		"issues.issue.toggle": () => void toggle(),
		"issues.issue.comment": () => void postComment(),
		"issues.issue.refresh": refresh,
	};
	for (const [command, run] of Object.entries(commands)) {
		panel.commands.register(command, run);
	}

	return {
		get issue() {
			return issue;
		},
		get absence() {
			return absence;
		},
		get closed() {
			return closed;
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
		get editing() {
			return editing;
		},
		get assigning() {
			return assigning;
		},
		get title() {
			return title;
		},
		set title(text: string) {
			title = text;
		},
		get description() {
			return description;
		},
		set description(text: string) {
			description = text;
		},
		get assignee() {
			return assignee;
		},
		set assignee(text: string) {
			assignee = text;
		},
		get comment() {
			return comment;
		},
		set comment(text: string) {
			comment = text;
		},
		startEdit() {
			if (!issue) return;
			title = issue.title;
			description = issue.description;
			editing = true;
		},
		cancelEdit() {
			editing = false;
		},
		startAssign() {
			assignee = issue?.assignee ?? "";
			assigning = true;
		},
		cancelAssign() {
			assigning = false;
		},
		assign: () => assign(assignee.trim() === "" ? null : assignee.trim()),
		unassign: () => assign(null),
		send: () => void send(),
		toggle: () => void toggle(),
		postComment: () => void postComment(),
		save: () => void save(),
		open,
		shortcut: (command: string) => panel.commands.keysFor(command),
		signIn: () => panel.openSettings("connectors"),
	};
};
