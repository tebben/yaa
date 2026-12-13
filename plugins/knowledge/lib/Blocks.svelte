<script lang="ts">
import type { Block } from "@yaa/contracts/kb";
import { tableCells } from "../format.ts";

// A document as the knowledge base keeps it: its blocks by type, with a mark
// where each page starts, which says its page in `data-page`, or `empty`
// when it has none.
let { blocks, empty }: { blocks: readonly Block[]; empty: string } = $props();
</script>

<div class="blocks">
	{#each blocks as block, index (index)}
		{#if block.page !== null && block.page !== blocks[index - 1]?.page}
			<div class="page" data-page={block.page}>Page {block.page}</div>
		{/if}
		{#if block.type === "heading"}
			<svelte:element
				this={`h${Math.min(block.level + 1, 6)}`}
				class="heading"
				data-level={Math.min(block.level, 3)}
				>{block.text}</svelte:element
			>
		{:else if block.type === "table"}
			<table class="table">
				<tbody>
					{#each tableCells(block.text) as row, at (at)}
						<tr>
							{#each row as cell, column (column)}
								{#if at === 0}
									<th>{cell}</th>
								{:else}
									<td>{cell}</td>
								{/if}
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		{:else if block.type === "code" || block.type === "formula"}
			<pre class="pre">{block.text}</pre>
		{:else}
			<p class="text" class:list={block.type === "list"}>{block.text}</p>
		{/if}
	{:else}
		<p class="text muted">{empty}</p>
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
.table {
	border-collapse: collapse;
	font-size: var(--text-sm);
	line-height: var(--leading-tight);
}
th,
td {
	padding: var(--spacing-1_5) var(--spacing-3) var(--spacing-1_5) 0;
	border-bottom: 1px solid var(--color-border);
	text-align: left;
	vertical-align: top;
}
th {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
</style>
