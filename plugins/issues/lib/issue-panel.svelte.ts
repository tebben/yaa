import type { PanelContext } from "@yaa/plugin-api/ui";
import { ISSUE_ABSENCE_BAR_HEIGHT, registerCommands } from "@yaa/ui";
import { createIssue } from "./issue.svelte.ts";

// The issue the worktree was started from, with what only a worktree has:
// its chat to send the issue to, and the panel's commands
// (docs/spec/04-connectors.md).
export const createIssuePanel = (panel: PanelContext) => {
	const issue = createIssue(panel, panel.project.id, panel.worktree.issue?.key);
	let sent = $state(false);
	let chat: string | undefined;

	panel.agents.watchActive((sessionId) => {
		chat = sessionId;
	}, issue.fail);

	$effect(() => {
		panel.setFixedHeight(
			issue.absence?.kind === "no-issue" ? ISSUE_ABSENCE_BAR_HEIGHT : undefined,
		);
	});

	const send = async () => {
		const detail = issue.issue;
		if (!detail) return;
		if (chat === undefined) {
			issue.fail("Start a chat to send the issue to an agent");
			return;
		}
		issue.clearProblem();
		try {
			await panel.agents.prompt(chat, "Work on this issue.", [
				{
					type: "issue",
					key: detail.key,
					title: detail.title,
					description: detail.description,
					url: detail.url,
				},
			]);
			sent = true;
		} catch (reason) {
			issue.fail(reason);
		}
	};

	registerCommands(panel.commands, {
		"issues.issue.send": () => void send(),
		"issues.issue.open": issue.open,
		"issues.issue.toggle": issue.toggle,
		"issues.issue.comment": issue.postComment,
		"issues.issue.refresh": issue.refresh,
	});

	return {
		issue,
		get sent() {
			return sent;
		},
		send: () => void send(),
		keys: (command: string) => panel.commands.keysFor(command),
	};
};
