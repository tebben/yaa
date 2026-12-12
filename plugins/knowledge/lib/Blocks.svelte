<script lang="ts">
import type { Block } from "@yaa/contracts/kb";

// A document as the knowledge base keeps it: its blocks by type, with a mark
// where each page starts.
let { blocks }: { blocks: readonly Block[] } = $props();
</script>

<div class="blocks">
	{#each blocks as block, index (index)}
		{#if block.page !== null && block.page !== blocks[index - 1]?.page}
			<div class="page">Page {block.page}</div>
		{/if}
		{#if block.type === "heading"}
			<svelte:element
				this={`h${Math.min(block.level + 1, 6)}`}
				class="heading"
				data-level={Math.min(block.level, 3)}
				>{block.text}</svelte:element
			>
		{:else if block.type === "code" ||
			block.type === "table" ||
			block.type === "formula"}
			<pre class="pre">{block.text}</pre>
		{:else}
			<p class="text" class:list={block.type === "list"}>{block.text}</p>
		{/if}
	{:else}
		<p class="text muted">No text yet.</p>
	{/each}
</div>

<style>
.blocks {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2_5);
	color: var(--color-text-soft);
	font-size: var(--text-base);
	line-height: var(--leading-prose);
}
.page {
	margin-top: var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.heading {
	margin: var(--spacing-2) 0 0;
	font-size: var(--text-base);
	color: var(--color-text);
	font-weight: var(--font-weight-semibold);
}
.heading[data-level="1"] {
	font-size: var(--text-title);
}
.heading[data-level="2"] {
	font-size: var(--text-lg);
}
.text {
	margin: 0;
	white-space: pre-wrap;
}
.muted {
	color: var(--color-text-muted);
}
.pre {
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3);
	overflow-x: auto;
	border-radius: var(--radius-control);
	background: var(--color-menu);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}
</style>
