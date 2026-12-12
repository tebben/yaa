<script lang="ts">
import type { Snippet } from "svelte";

// A filter: pressed while it applies.
let {
	pressed,
	onclick,
	children,
}: { pressed: boolean; onclick(): void; children: Snippet } = $props();
</script>

<button
	type="button"
	class="chip"
	class:pressed
	aria-pressed={pressed}
	{onclick}
>
	{@render children()}
</button>

<style>
.chip {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-5);
	padding: 0 var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.chip:hover {
	background: var(--color-hover);
}
.chip.pressed {
	border-color: var(--color-focus);
	background: var(--color-accent-soft);
	color: var(--color-text);
}
</style>
