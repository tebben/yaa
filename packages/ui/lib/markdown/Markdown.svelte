<script lang="ts">
import type { MarkedToken, Token } from "marked";
import CodeBlock from "./CodeBlock.svelte";
import { markedTokens, parseMarkdown } from "./markdown-tokens.ts";

// Markdown written by others, such as an issue or its comments, drawn as
// elements: links open in the browser, images show as links, and what is
// HTML shows as text.
let { text }: { text: string } = $props();

const tokens = $derived(parseMarkdown(text));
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
			<code>{token.text}</code>
		{:else if token.type === "link"}
			{#if /^https?:\/\//i.test(token.href)}
				<a
					href={token.href}
					title={token.href}
					target="_blank"
					rel="noreferrer"
				>
					{@render inline(token.tokens)}
				</a>
			{:else}
				{@render inline(token.tokens)}
			{/if}
		{:else if token.type === "image"}
			{token.text || token.href}
		{:else if token.type === "text" && token.tokens}
			{@render inline(token.tokens)}
		{:else if token.type === "checkbox"}
			<input type="checkbox" checked={token.checked} disabled>
		{:else if token.type === "text" ||
			token.type === "escape" ||
			token.type === "html"}
			{token.text}
		{/if}
	{/each}
{/snippet}

{#snippet blocks(list: MarkedToken[])}
	{#each list as token, index (index)}
		{#if token.type === "paragraph"}
			<p>{@render inline(token.tokens)}</p>
		{:else if token.type === "text"}
			{#if token.tokens}
				{@render inline(token.tokens)}
			{:else}
				{token.text}
			{/if}
		{:else if token.type === "heading"}
			<svelte:element this={`h${token.depth}`}>
				{@render inline(token.tokens)}
			</svelte:element>
		{:else if token.type === "code"}
			<CodeBlock code={token.text} language={token.lang ?? ""} />
		{:else if token.type === "blockquote"}
			<blockquote>{@render blocks(markedTokens(token.tokens))}</blockquote>
		{:else if token.type === "list"}
			<svelte:element
				this={token.ordered ? "ol" : "ul"}
				start={token.start === "" ? undefined : token.start}
			>
				{#each token.items as item, at (at)}
					<li>{@render blocks(markedTokens(item.tokens))}</li>
				{/each}
			</svelte:element>
		{:else if token.type === "table"}
			<table>
				<thead>
					<tr>
						{#each token.header as cell, at (at)}
							<th style:text-align={cell.align ?? "left"}>
								{@render inline(cell.tokens)}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each token.rows as row, at (at)}
						<tr>
							{#each row as cell, column (column)}
								<td style:text-align={cell.align ?? "left"}>
									{@render inline(cell.tokens)}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		{:else if token.type === "hr"}
			<hr>
		{:else if token.type === "html"}
			<p>{token.text}</p>
		{/if}
	{/each}
{/snippet}

<div class="yaa-prose">{@render blocks(tokens)}</div>
