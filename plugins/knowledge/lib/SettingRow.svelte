<script lang="ts">
import type { Snippet } from "svelte";

// A row of a settings card: what it sets and a line under it, then its
// control.
let {
	title,
	note,
	end,
	children,
}: {
	title: string;
	note?: string | undefined;
	end?: Snippet;
	children?: Snippet;
} = $props();
</script>

<div class="row">
	<span class="text">
		<span class="title">{title}</span>
		{#if note !== undefined}
			<span class="note">{note}</span>
		{/if}
		{#if children !== undefined}
			{@render children()}
		{/if}
	</span>
	{#if end !== undefined}
		{@render end()}
	{/if}
</div>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	padding: var(--spacing-2_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
.row:first-child {
	border-top: 0;
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}
.title {
	color: var(--color-text);
	font-size: var(--text-sm);
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.row :global(.select) {
	min-width: calc(var(--spacing-4) * 11);
}
</style>
