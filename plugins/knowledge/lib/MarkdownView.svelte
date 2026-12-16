<script lang="ts">
import type { Block } from "@yaa/contracts/kb";
import { CodeBlock, Markdown } from "@yaa/ui";
import { formattedMarkdown } from "../format.ts";
import Outline from "./Outline.svelte";

// A Markdown file, formatted, without its front matter, or as its source;
// in reading mode its headings beside it, to jump to.
let {
	text,
	source,
	blocks,
	reading,
}: {
	text: string;
	source: boolean;
	blocks: readonly Block[];
	reading: boolean;
} = $props();
let prose = $state<HTMLElement | undefined>(undefined);
</script>

<div class="view">
	{#if reading && !source}
		<Outline {blocks} root={prose} />
	{/if}
	<div class="scroll">
		{#if source}
			<div class="code">
				<CodeBlock code={text} language="markdown" numbered />
			</div>
		{:else}
			<div class="prose" bind:this={prose}>
				<Markdown text={formattedMarkdown(text)} />
			</div>
		{/if}
	</div>
</div>

<style>
.view {
	display: flex;
	flex: 1;
	min-height: 0;
}
.scroll {
	flex: 1;
	min-width: 0;
	overflow: auto;
}
.prose {
	max-width: var(--spacing-reading);
	margin: 0 auto;
	padding: var(--spacing-4_5) var(--spacing-4) var(--spacing-4);
	font-size: var(--text-base);
	line-height: var(--leading-prose);
}
.code {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}
.code :global(pre) {
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3);
}
</style>
