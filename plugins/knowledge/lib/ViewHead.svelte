<script lang="ts">
import type { Snippet } from "svelte";

// A view's header: what it shows, a muted detail after it, and its actions at
// the end.
let {
	title,
	detail = "",
	actions,
}: { title: string; detail?: string; actions?: Snippet } = $props();
</script>

<header class="head">
	<h2 class="title">{title}</h2>
	{#if detail !== ""}
		<span class="detail">{detail}</span>
	{/if}
	{#if actions}
		<span class="actions">{@render actions()}</span>
	{/if}
</header>

<style>
.head {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2_5);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2) 0 var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}
.title {
	margin: 0;
	overflow: hidden;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.detail {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.actions {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	margin-left: auto;
}
</style>
