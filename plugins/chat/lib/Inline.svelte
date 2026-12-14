<script lang="ts">
import { markedTokens } from "@yaa/ui/markdown";
import type { Token } from "marked";
import ChatImage from "./ChatImage.svelte";
import CitationChip from "./CitationChip.svelte";
import { citedParts } from "./citations.ts";
import FileLink from "./FileLink.svelte";
import { mentionedFile } from "./file-reference.ts";
import { linkedImage } from "./image-references.ts";
import Link from "./Link.svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// The inline part of an agent's markdown.
let { tokens, view }: { tokens: Token[]; view: TranscriptView } = $props();
</script>

{#snippet inline(list: Token[])}
	{#each markedTokens(list) as token, index (index)}
		{#if token.type === "strong"}
			<strong>{@render inline(token.tokens)}</strong>
		{:else if token.type === "em"}
			<em>{@render inline(token.tokens)}</em>
		{:else if token.type === "del"}
			<del>{@render inline(token.tokens)}</del>
		{:else if token.type === "br"}
			<br>
		{:else if token.type === "codespan"}
			{@const file = mentionedFile(token.text, view.root)}
			{#if file}
				<FileLink {file} {view}><code>{token.text}</code></FileLink>
			{:else}
				<code>{token.text}</code>
			{/if}
		{:else if token.type === "link"}
			<Link href={token.href} {view}>{@render inline(token.tokens)}</Link>
		{:else if token.type === "image"}
			{@const path = linkedImage(token.href, view.root)}
			{#snippet link()}
				<Link href={token.href} {view}>{token.text || token.href}</Link>
			{/snippet}
			{#if path}
				<ChatImage {path} alt={token.text || path} {view} fallback={link} />
			{:else}
				{@render link()}
			{/if}
		{:else if token.type === "text" && token.tokens}
			{@render inline(token.tokens)}
		{:else if token.type === "checkbox"}
			<input type="checkbox" checked={token.checked} disabled>
		{:else if token.type === "text"}
			{#each citedParts(token.text, view.citations) as part, at (at)}
				{#if "citation" in part}
					<CitationChip citation={part.citation} {view} />
				{:else}
					{part.text}
				{/if}
			{/each}
		{:else if token.type === "escape" || token.type === "html"}
			{token.text}
		{/if}
	{/each}
{/snippet}

{@render inline(tokens)}
