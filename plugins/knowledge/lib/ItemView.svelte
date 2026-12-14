<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import Blocks from "./Blocks.svelte";

// An issue, a pull request or a message: its title, what its source says
// of it, such as its state and branches, its tags, then its text and
// comments.
let { content }: { content: DocumentContent } = $props();
const document = $derived(content.document);
</script>

<div class="scroll">
	<header>
		<h2>{document.title}</h2>
		{#if document.details.length > 0}
			<p class="meta">
				{#each document.details as [label, value] (label)}
					<span><span class="label">{label}</span> {value}</span>
				{/each}
			</p>
		{/if}
		{#if document.tags.length > 0}
			<p class="meta">
				{#each document.tags as tag (tag.name)}
					<span class="tag">{tag.name}</span>
				{/each}
			</p>
		{/if}
	</header>
	<div class="prose"><Blocks blocks={content.blocks} empty="No text" /></div>
</div>

<style>
.scroll {
	flex: 1;
	min-height: 0;
	overflow: auto;
}
header {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3_5) var(--spacing-4) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
h2 {
	margin: 0;
	font-size: var(--text-title);
	font-weight: var(--font-weight-semibold);
}
.meta {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-2);
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.label {
	color: var(--color-text-soft);
}
.tag {
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-text-soft);
}
.prose {
	max-width: var(--spacing-reading);
	padding: var(--spacing-3) var(--spacing-4);
	font-size: var(--text-sm);
	line-height: var(--leading-prose);
}
</style>
