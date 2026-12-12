<script lang="ts">
import type { Snippet } from "svelte";

// A titled group of rows on a quiet card, as Settings groups its settings.
// `detail` sits muted after the title, `actions` at the title row's end.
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
	gap: var(--spacing-2);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-control);
	padding: 0 var(--spacing-1) 0 var(--spacing-3);
}
.title {
	margin: 0;
	color: var(--color-text);
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}
.detail {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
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
	border-radius: var(--radius-panel);
	background: var(--color-menu);
}
.card > :global(* + *) {
	border-top: 1px solid var(--color-border);
}
</style>
