<script lang="ts">
import type { Snippet } from "svelte";

// Rows of a label and its value in a box, as `dt` and `dd` pairs: a
// document's properties or its file. Narrower labels `side`.
let { side, children }: { side: boolean; children: Snippet } = $props();
</script>

<dl class={["props", { side }]}>
	{@render children()}
</dl>

<style>
.props {
	display: grid;
	grid-template-columns: var(--spacing-form-label) 1fr;
	margin: 0;
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
	font-size: var(--text-sm);
}
.side {
	grid-template-columns: calc(var(--spacing-form-label) - var(--spacing-4)) 1fr;
}
.props :global(dt),
.props :global(dd) {
	margin: 0;
	padding: var(--spacing-1_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
.props :global(dt:first-of-type),
.props :global(dt:first-of-type + dd) {
	border-top: 0;
}
.props :global(dt) {
	color: var(--color-text-muted);
}
.props :global(dd) {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
	color: var(--color-text);
	overflow-wrap: anywhere;
}
</style>
