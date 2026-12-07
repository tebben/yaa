<script lang="ts">
import X from "@lucide/svelte/icons/x";
import { type IssueDetail, issueLabel } from "@yaa/contracts/issue-tracker";
import { ago, IconButton } from "@yaa/ui";
import IssueIcon from "./IssueIcon.svelte";

// The issue in one glance: its state, title, key, who opened it and when.
// In a modal it ends in the close button.
let {
	issue,
	closed,
	onclose,
}: {
	issue: IssueDetail;
	closed: boolean;
	onclose?: (() => void) | undefined;
} = $props();
const now = Date.now();
</script>

<header class="summary">
	<div class="title">
		<IssueIcon {closed} class="size-4" />
		<span class="name">{issue.title}</span>
		<span class={["pill", closed ? "closed" : "open"]}
			>{closed ? "Closed" : "Open"}</span
		>
		{#if onclose}
			<IconButton icon={X} label="Close" onclick={onclose} />
		{/if}
	</div>
	<p class="meta">
		<span class="mono">{issueLabel(issue.key)}</span>
		{#if issue.author}
			<span aria-hidden="true">·</span>
			<span>opened by {issue.author}</span>
		{/if}
		<span aria-hidden="true">·</span>
		<span>{ago(issue.createdAt, now)}</span>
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
.title > :global(svg) {
	flex: none;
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
.pill {
	flex: none;
	padding: 0 var(--spacing-2);
	border-radius: 9px;
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	line-height: 18px;
}
.open {
	background: color-mix(in srgb, var(--color-tone-green) 14%, transparent);
	color: var(--color-tone-green);
}
.closed {
	background: color-mix(in srgb, var(--color-tone-purple) 14%, transparent);
	color: var(--color-tone-purple);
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
