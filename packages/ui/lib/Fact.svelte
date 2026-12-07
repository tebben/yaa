<script lang="ts">
import type { Snippet } from "svelte";

// One line of `Facts`: its label, then the value, which may be a picker.
let { label, children }: { label: string; children: Snippet } = $props();
</script>

<div class="fact">
	<dt>{label}</dt>
	<dd>{@render children()}</dd>
</div>

<style>
/* The label stays on the value's first line when the value wraps. */
.fact {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2);
}
dt {
	flex: none;
	width: 4.5rem;
	line-height: var(--spacing-control);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-transform: uppercase;
}
dd {
	display: flex;
	flex: 1;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1);
	min-width: 0;
	min-height: var(--spacing-control);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
</style>
