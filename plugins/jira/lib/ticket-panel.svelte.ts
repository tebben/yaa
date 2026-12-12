import type { PanelContext } from "@yaa/plugin-api/ui";
import { ISSUE_ABSENCE_BAR_HEIGHT, registerCommands } from "@yaa/ui";
import { createTicket } from "./ticket.svelte.ts";

// The ticket the worktree was started from, with what only a worktree has:
// its chat to send the ticket to, and the panel's commands
// (docs/spec/04-connectors.md).
export const createTicketPanel = (panel: PanelContext) => {
	const ticket = createTicket(
		panel,
		panel.project.id,
		panel.worktree.issue?.key,
	);
	let sent = $state(false);
	let chat: string | undefined;

	panel.agents.watchActive((sessionId) => {
		chat = sessionId;
	}, ticket.fail);

	$effect(() => {
		panel.setFixedHeight(
			ticket.absence?.kind === "no-issue"
				? ISSUE_ABSENCE_BAR_HEIGHT
				: undefined,
		);
	});

	const send = async () => {
		const detail = ticket.ticket;
		if (!detail) return;
		if (chat === undefined) {
			ticket.fail("Start a chat to send the ticket to an agent");
			return;
		}
		ticket.clearProblem();
		try {
			await panel.agents.prompt(chat, "Work on this ticket.", [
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
			ticket.fail(reason);
		}
	};

	registerCommands(panel.commands, {
		"jira.ticket.send": () => void send(),
		"jira.ticket.open": ticket.open,
		"jira.ticket.comment": ticket.postComment,
		"jira.ticket.refresh": ticket.refresh,
	});

	return {
		ticket,
		get sent() {
			return sent;
		},
		send: () => void send(),
		keys: (command: string) => panel.commands.keysFor(command),
	};
};
