<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import Copy from "@lucide/svelte/icons/copy";
import { IconButton } from "@yaa/ui";
import { createCodeBlock } from "./code-block.svelte.ts";
import type { CodeLines } from "./highlight.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// A fenced code block, highlighted once it is whole and on screen.
let {
	code,
	language,
	done,
	view,
}: {
	code: string;
	language: string;
	done: boolean;
	view: TranscriptView;
} = $props();

const block = createCodeBlock({
	code: () => code,
	language: () => language,
	done: () => done,
	copy: (text, copied) => view.copyCode(text, copied),
});
</script>

{#snippet content(tokens?: CodeLines)}
	<pre
		class={view.codeLineNumbers ? "numbered" : undefined}
		style:--line-digits={`${String(block.textLines.length).length}ch`}
	><code>{#each block.textLines as line, index (index)}<span class="line">{#if view.codeLineNumbers}<span class="number" data-line={index + 1} aria-hidden="true"></span>{/if}<span class="source">{#if tokens?.[index]}{#each tokens[index] ?? [] as token, at (at)}<span style:color={token.color}>{token.content}</span>{/each}{:else}{line}{/if}</span></span>{/each}</code></pre>
{/snippet}

<div class="code-block">
	<div class="header">
		<span class="language">{block.label}</span>
		<IconButton
			icon={block.copied ? Check : Copy}
			label={block.copied ? "Copied" : "Copy code"}
			onclick={block.copy}
		/>
	</div>
	{#await block.tokens}
		{@render content()}
	{:then tokens}
		{@render content(tokens)}
	{:catch}
		<!-- A grammar that fails leaves the code readable. -->
		{@render content()}
	{/await}
</div>

<style>
.code-block {
	min-width: 0;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-panel);
	background: var(--color-chrome);
}

.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	padding: var(--spacing-1) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}

.language {
	min-width: 0;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}

.code-block pre {
	overflow-x: visible;
	border: 0;
	border-radius: var(--radius-panel);
	white-space: normal;
}

.line {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	min-height: var(--leading-tight);
}

.numbered .line {
	grid-template-columns: calc(var(--line-digits) + var(--spacing-3)) minmax(
			0,
			1fr
		);
}

.number {
	padding-right: var(--spacing-3);
	color: var(--color-text-muted);
	text-align: right;
	user-select: none;
}

.number::before {
	content: attr(data-line);
}

.source {
	min-width: 0;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
</style>
