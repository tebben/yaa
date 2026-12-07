<script lang="ts">
import ExternalLink from "@lucide/svelte/icons/external-link";
import Pencil from "@lucide/svelte/icons/pencil";
import {
	CommentBox,
	IconButton,
	IssueAbsence,
	IssueBody,
	IssueFoot,
} from "@yaa/ui";
import { navScroll } from "@yaa/ui/focus";
import type { Snippet } from "svelte";
import TicketFacts from "./TicketFacts.svelte";
import TicketHeader from "./TicketHeader.svelte";
import TitleEditor from "./TitleEditor.svelte";
import type { Ticket } from "./ticket.svelte.ts";

// A ticket to read and work on, in the worktree's panel or the overview's
// modal: the summary, its status, assignee and priority, what it says and its
// comments with a box for one more, and a foot with the view's own primary
// action before edit and open in the browser.
let {
	ticket,
	primary,
	keys,
	onclose,
}: {
	ticket: Ticket;
	primary: Snippet;
	keys: (command: string) => readonly string[];
	onclose?: (() => void) | undefined;
} = $props();
const detail = $derived(ticket.ticket);
const absence = $derived(ticket.absence);
</script>

<section class="ticket" aria-label="Jira ticket">
	{#if detail}
		<TicketHeader ticket={detail} {onclose} />
		<TicketFacts {ticket} {detail} />
		<div class="body" {@attach navScroll}>
			{#if ticket.editing}
				<TitleEditor {ticket} />
			{/if}
			<IssueBody description={detail.description} comments={detail.comments} />
			<CommentBox
				bind:value={() => ticket.comment, (text) => (ticket.comment = text)}
				busy={ticket.busy}
				onpost={ticket.postComment}
			/>
		</div>
		<IssueFoot {primary} problem={ticket.problem}>
			<IconButton
				icon={Pencil}
				label="Edit the title"
				disabled={ticket.editing}
				onclick={ticket.startEdit}
			/>
			<IconButton
				icon={ExternalLink}
				label="Open in the browser"
				shortcut={keys("jira.ticket.open")}
				onclick={ticket.open}
			/>
		</IssueFoot>
	{:else if absence?.kind === "loading"}
		<p class="note">Reading the ticket…</p>
	{:else if absence}
		<IssueAbsence {absence} onsignin={ticket.signIn} />
	{/if}
</section>

<style>
.ticket {
	display: flex;
	flex: 1;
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

.body:focus {
	outline: none;
}
.note {
	padding: var(--spacing-3);
	color: var(--color-text-muted);
}
</style>
