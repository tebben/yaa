<script lang="ts">
import type { Snippet } from "svelte";

// One line of `Facts`: its label, marked when the value is required, then
// the value, which may be a picker.
let {
	label,
	required = false,
	children,
}: { label: string; required?: boolean; children: Snippet } = $props();
</script>

<div class="fact">
	<dt>
		{label}{#if required}
			<span class="required">*</span>
		{/if}
	</dt>
	<dd>{@render children()}</dd>
</div>

<style>
/* A row of the `Facts` grid. The label stays on the value's first line when
   the value wraps. */
.fact {
	display: grid;
	grid-column: 1 / -1;
	grid-template-columns: subgrid;
	align-items: start;
}
dt {
	min-width: 4.5rem;
	line-height: var(--spacing-control);
	white-space: nowrap;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-transform: uppercase;
}
.required {
	margin-left: var(--spacing-1);
	color: var(--color-state-attention);
}
dd {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1);
	min-width: 0;
	min-height: var(--spacing-control);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
</style>
