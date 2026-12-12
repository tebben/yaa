<script lang="ts">
import type { Snippet } from "svelte";

// A titled group of rows on one card, as the mockup groups results: a small
// heading with its count, then the rows. `actions` sit at the heading's end.
let {
	title,
	detail = "",
	actions,
	children,
}: {
	title: string;
	detail?: string;
	actions?: Snippet;
	children: Snippet;
} = $props();
</script>

<section class="group" aria-label={title}>
	<div class="head">
		<h2 class="title">{title}</h2>
		{#if detail !== ""}
			<span class="detail">{detail}</span>
		{/if}
		{#if actions}
			<span class="actions">{@render actions()}</span>
		{/if}
	</div>
	<div class="card">{@render children()}</div>
</section>

<style>
.group {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-height: var(--spacing-control);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.title {
	margin: 0;
	font: inherit;
}
.detail {
	font-variant-numeric: tabular-nums;
}
.actions {
	display: flex;
	gap: var(--spacing-1);
	margin-left: auto;
}
.card {
	display: flex;
	flex-direction: column;
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.card > :global(* + *) {
	border-top: 1px solid var(--color-border);
}
</style>
