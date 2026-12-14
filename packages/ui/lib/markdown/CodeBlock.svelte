<script lang="ts">
import { highlightCode } from "@yaa/syntax/highlighter";

// A fenced code block, syntax-highlighted with Shiki once complete. A
// `numbered` one, such as a whole file in a viewer, numbers its lines.
let {
	code,
	language = "",
	done = true,
	numbered = false,
}: {
	code: string;
	language?: string;
	done?: boolean;
	numbered?: boolean;
} = $props();

const lines = $derived(done ? highlightCode(code, language) : undefined);
</script>

{#snippet plain()}
	{#if numbered}
		<pre
			class="numbered"
		><code>{#each code.split("\n") as line, index (index)}<span class="line">{line}</span>{"\n"}{/each}</code></pre>
	{:else}
		<pre><code>{code}</code></pre>
	{/if}
{/snippet}

{#await lines}
	{@render plain()}
{:then tokens}
	{#if tokens && numbered}
		<pre
			class="numbered"
		><code>{#each tokens as line, index (index)}<span class="line">{#each line as token, at (at)}<span style:color={token.color}>{token.content}</span>{/each}</span>{"\n"}{/each}</code></pre>
	{:else if tokens}
		<pre
		><code>{#each tokens as line, index (index)}{#if index > 0}{"\n"}{/if}{#each line as token, at (at)}<span style:color={token.color}>{token.content}</span>{/each}{/each}</code></pre>
	{:else}
		{@render plain()}
	{/if}
{:catch}
	<!-- A grammar that fails leaves the code readable. -->
	{@render plain()}
{/await}

<style>
.numbered code {
	counter-reset: line;
}
.numbered .line::before {
	display: inline-block;
	width: calc(var(--spacing-4) * 2);
	margin-right: var(--spacing-3_5);
	color: var(--color-text-muted);
	text-align: right;
	opacity: 0.6;
	counter-increment: line;
	content: counter(line);
	user-select: none;
}
</style>
