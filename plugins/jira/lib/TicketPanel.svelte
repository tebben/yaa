<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";
import { CommentBox, IssueAbsence, IssueComments, Markdown } from "@yaa/ui";
import { untrack } from "svelte";
import TicketHeader from "./TicketHeader.svelte";
import { createTicketPanel } from "./ticket-panel.svelte.ts";

// The ticket the worktree was started from: read it, send it to the chat,
// comment, move it to another status and assign it. Its description is
// Jira's own document format, shown read-only
// (docs/spec/04-connectors.md).
let { panel }: PanelProps = $props();
const tickets = createTicketPanel(untrack(() => panel));
const ticket = $derived(tickets.ticket);
const absence = $derived(tickets.absence);
</script>

<section class="ticket" aria-label="Jira ticket">
	{#if ticket}
		<TicketHeader {tickets} {ticket} />
		<div class="body">
			{#if ticket.description.trim() !== ""}
				<Markdown text={ticket.description} />
			{:else}
				<p class="muted">No description.</p>
			{/if}
			<IssueComments comments={ticket.comments} />
		</div>
		{#if tickets.problem}
			<p class="problem" role="alert">{tickets.problem}</p>
		{/if}
		<CommentBox
			bind:value={() => tickets.comment, (text) => (tickets.comment = text)}
			busy={tickets.busy}
			onpost={tickets.postComment}
		/>
	{:else if absence?.kind === "loading"}
		<p class="muted note">Reading the ticket…</p>
	{:else if absence}
		<IssueAbsence {absence} onsignin={tickets.signIn} />
	{/if}
</section>

<style>
.ticket {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-4);
	min-height: 0;
	padding: var(--spacing-3);
	overflow: hidden auto;
	font-size: var(--text-sm);
}
.muted {
	color: var(--color-text-muted);
}
.note {
	padding: var(--spacing-3);
}
.problem {
	flex: none;
	padding: var(--spacing-1_5) var(--spacing-3);
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
