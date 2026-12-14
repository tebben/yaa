<script lang="ts">
import type { Snippet } from "svelte";

// A group of a space's home: its heading, how many it holds, an action at
// the end of the heading, then its card or chips.
let {
	title,
	count,
	action,
	card = true,
	children,
}: {
	title: string;
	count?: number | undefined;
	action?: Snippet;
	card?: boolean;
	children: Snippet;
} = $props();
</script>

<section>
	<h3>
		{title}
		{#if count !== undefined}
			<span class="count">{count}</span>
		{/if}
		{#if action !== undefined}
			<span class="action">{@render action()}</span>
		{/if}
	</h3>
	<div class={{ card }}>{@render children()}</div>
</section>

<style>
h3 {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	margin: 0;
	padding: var(--spacing-4_5) 0 var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.count {
	font-variant-numeric: tabular-nums;
}
.action {
	margin-left: auto;
	letter-spacing: 0;
	text-transform: none;
}
.card {
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
}
</style>
