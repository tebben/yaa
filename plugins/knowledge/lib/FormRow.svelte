<script lang="ts">
import type { Snippet } from "svelte";

// A row of a sheet's form: its label on the left, its field on the right.
let {
	label,
	top = false,
	children,
}: { label: string; top?: boolean; children: Snippet } = $props();
</script>

<div class={["row", { top }]}>
	<span class="label">{label}</span>
	<div class="field">{@render children()}</div>
</div>

<style>
.row {
	display: grid;
	grid-template-columns: var(--spacing-form-label) 1fr;
	gap: var(--spacing-2_5);
	align-items: center;
	padding: var(--spacing-2) 0;
	border-top: 1px solid var(--color-border);
}
.row:first-child {
	border-top: 0;
}
.top {
	align-items: start;
}
.top .label {
	padding-top: var(--spacing-2_5);
}
.label {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.field {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
}
.field > :global(*:first-child) {
	flex: 1;
}
</style>
