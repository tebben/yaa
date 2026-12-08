<script lang="ts">
import { markedTokens, parseMarkdown } from "@yaa/ui/markdown";
import type { MarkedToken } from "marked";
import ChatImage from "./ChatImage.svelte";
import CodeBlock from "./CodeBlock.svelte";
import Inline from "./Inline.svelte";
import { namedImages } from "./image-references.ts";
import Table from "./Table.svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// An agent's markdown. While it streams, the last block is not done, so code
// in it stays plain.
let {
	text,
	view,
	streaming,
}: { text: string; view: TranscriptView; streaming: boolean } = $props();

const tokens = $derived(parseMarkdown(text));
const images = $derived(namedImages(tokens, view.root));
</script>

<!-- At the top level, the images a block names follow it. -->
{#snippet blocks(list: MarkedToken[], open: boolean, named: string[][] = [])}
	{#each list as token, index (index)}
		{#if token.type === "paragraph"}
			<p><Inline tokens={token.tokens} {view} /></p>
		{:else if token.type === "text"}
			{#if token.tokens}
				<Inline tokens={token.tokens} {view} />
			{:else}
				{token.text}
			{/if}
		{:else if token.type === "heading"}
			<svelte:element this={`h${token.depth}`}>
				<Inline tokens={token.tokens} {view} />
			</svelte:element>
		{:else if token.type === "code"}
			<CodeBlock
				code={token.text}
				language={token.lang ?? ""}
				done={!(open && index === list.length - 1)}
				{view}
			/>
		{:else if token.type === "blockquote"}
			<blockquote>
				{@render blocks(markedTokens(token.tokens), false)}
			</blockquote>
		{:else if token.type === "list"}
			<svelte:element
				this={token.ordered ? "ol" : "ul"}
				start={token.start === "" ? undefined : token.start}
			>
				{#each token.items as item, at (at)}
					<li>
						{@render blocks(markedTokens(item.tokens), false)}
					</li>
				{/each}
			</svelte:element>
		{:else if token.type === "checkbox"}
			<input type="checkbox" checked={token.checked} disabled>
		{:else if token.type === "table"}
			<Table table={token} {view} />
		{:else if token.type === "hr"}
			<hr>
		{:else if token.type === "html"}
			<p>{token.text}</p>
		{/if}
		{#each named[index] ?? [] as path (path)}
			<ChatImage {path} alt={path} {view} />
		{/each}
	{/each}
{/snippet}

<div class="yaa-prose">{@render blocks(tokens, streaming, images)}</div>
