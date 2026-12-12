<script lang="ts">
import type { Snippet } from "svelte";

// A labelled field of a form, with a muted note at the label's end.
let {
	label,
	detail = "",
	children,
}: { label: string; detail?: string; children: Snippet } = $props();
</script>

<div class="field">
	<div class="label">
		<span>{label}</span><span class="detail">{detail}</span>
	</div>
	{@render children()}
</div>

<style>
.field {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	min-width: 0;
}
.label {
	display: flex;
	justify-content: space-between;
	gap: var(--spacing-2);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.detail {
	color: var(--color-text-muted);
	font-variant-numeric: tabular-nums;
}
</style>
