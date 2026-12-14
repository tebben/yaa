<script lang="ts">
import type { Snippet } from "svelte";

// A block of a space's settings: a small heading, with an action at its
// end, then what it sets. `count` follows the heading, muted.
let {
	title,
	count,
	actions,
	children,
}: {
	title: string;
	count?: number | undefined;
	actions?: Snippet;
	children: Snippet;
} = $props();
</script>

<section class="block" aria-label={title}>
	<div class="head">
		<h3>
			{title}
			{#if count !== undefined}
				<span class="count">{count}</span>
			{/if}
		</h3>
		{#if actions}
			{@render actions()}
		{/if}
	</div>
	{@render children()}
</section>

<style>
.count {
	margin-left: var(--spacing-1);
	color: var(--color-text-muted);
	font-variant-numeric: tabular-nums;
}
.block {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}
.head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	min-height: var(--spacing-control);
}
h3 {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
</style>
