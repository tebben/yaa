<script lang="ts">
import GitBranch from "@lucide/svelte/icons/git-branch";
import Plus from "@lucide/svelte/icons/plus";
import type { JiraIssueSummary } from "@yaa/contracts/jira";
import type { ProjectPanelContext } from "@yaa/plugin-api/ui";
import { Button, Icon, Modal } from "@yaa/ui";
import { onDestroy, untrack } from "svelte";
import TicketView from "./TicketView.svelte";
import { createTicket } from "./ticket.svelte.ts";

// A ticket of the overview, read in a modal over the list or board, with
// starting or opening its worktree as the primary action. Esc closes it and
// gives focus back to the ticket (docs/spec/04-connectors.md).
let {
	panel,
	ticketKey,
	worktree,
	onact,
	onclose,
}: {
	panel: ProjectPanelContext;
	ticketKey: string;
	worktree: { branch: string } | undefined;
	onact: (ticket: JiraIssueSummary) => void;
	onclose: () => void;
} = $props();
const ticket = untrack(() => createTicket(panel, panel.project.id, ticketKey));
onDestroy(ticket.dispose);
// The app's keys do not reach into a modal, so none are shown.
const keys = () => [];
</script>

{#snippet primary()}
	<Button
		variant="primary"
		onclick={() => {
			if (ticket.ticket) onact(ticket.ticket);
		}}
	>
		<Icon icon={worktree ? GitBranch : Plus} class="size-3.5" />
		<span class="words"
			>{worktree ? `Open ${worktree.branch}` : "New worktree"}</span
		>
	</Button>
{/snippet}

<Modal label={`Ticket ${ticketKey}`} size="medium" {onclose}>
	<TicketView {ticket} {primary} {keys} {onclose} />
</Modal>

<style>
.words {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
