<script lang="ts">
// The hello plugin's step view: what Shout handed back, as a card on an Ask
// or on the run page.
import type { WorkflowViewProps } from "@yaa/plugin-api/ui";

let { view }: WorkflowViewProps = $props();
const text = $derived(
	typeof view.output?.["text"] === "string" ? view.output["text"] : null,
);
</script>

<div class="card">
	{#if text === null}
		<span class="muted">Nothing shouted yet</span>
	{:else}
		<span class="text">{text}</span>
	{/if}
	<span class="muted">from step {view.step}</span>
</div>

<style>
.card {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3);
	border: 1px solid var(--color-border);
	border-left: 3px solid var(--color-accent);
	border-radius: var(--radius-control);
	background: var(--color-chrome);
}
.text {
	color: var(--color-text);
	font-size: var(--text-base);
	font-weight: var(--font-weight-semibold);
}
.muted {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
