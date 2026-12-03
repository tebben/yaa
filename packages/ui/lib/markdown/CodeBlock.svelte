<script lang="ts">
import { highlightCode } from "@yaa/syntax/highlighter";

// A fenced code block, syntax-highlighted with Shiki once complete.
let {
	code,
	language = "",
	done = true,
}: { code: string; language?: string; done?: boolean } = $props();

const lines = $derived(done ? highlightCode(code, language) : undefined);
</script>

{#await lines}
	<pre><code>{code}</code></pre>
{:then tokens}
	{#if tokens}
		<pre
		><code>{#each tokens as line, index (index)}{#if index > 0}{"\n"}{/if}{#each line as token, at (at)}<span style:color={token.color}>{token.content}</span>{/each}{/each}</code></pre>
	{:else}
		<pre><code>{code}</code></pre>
	{/if}
{:catch}
	<!-- A grammar that fails leaves the code readable. -->
	<pre><code>{code}</code></pre>
{/await}
