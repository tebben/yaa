<script lang="ts">
import X from "@lucide/svelte/icons/x";
import type { JiraIssueDetail } from "@yaa/contracts/jira";
import { ago, IconButton } from "@yaa/ui";
import StatusPill from "./StatusPill.svelte";
import TypeIcon from "./TypeIcon.svelte";

// The ticket in one glance: its type, title and status, its key, who made it
// and when. In a modal it ends in the close button.
let {
	ticket,
	onclose,
}: { ticket: JiraIssueDetail; onclose?: (() => void) | undefined } = $props();
const now = Date.now();
</script>

<header class="summary">
	<div class="title">
		<TypeIcon type={ticket.issueType} />
		<span class="name">{ticket.title}</span>
		<StatusPill name={ticket.state} category={ticket.stateCategory} />
		{#if onclose}
			<IconButton icon={X} label="Close" onclick={onclose} />
		{/if}
	</div>
	<p class="meta">
		<span class="mono">{ticket.key}</span>
		<span aria-hidden="true">·</span>
		<span>{ticket.issueType}</span>
		{#if ticket.reporter}
			<span aria-hidden="true">·</span>
			<span>by {ticket.reporter}</span>
		{/if}
		<span aria-hidden="true">·</span>
		<span>{ago(ticket.createdAt, now)}</span>
	</p>
</header>

<style>
.summary {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.title {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2);
}
.title :global(.type) {
	margin-top: var(--spacing-0_5);
}
.name {
	display: -webkit-box;
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
	line-height: var(--leading-tight);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	overflow-wrap: anywhere;
}
.meta {
	display: flex;
	gap: var(--spacing-1_5);
	padding-left: calc(var(--spacing-4) + var(--spacing-2));
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.mono {
	font-family: var(--font-mono);
}
</style>
