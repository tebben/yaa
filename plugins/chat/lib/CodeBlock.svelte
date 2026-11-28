<script lang="ts">
import { highlight } from "./highlight.ts";

// A fenced code block, highlighted once it is whole and on screen.
let {
	code,
	language,
	done,
}: { code: string; language: string; done: boolean } = $props();

// A fence's info line starts with the language.
const lines = $derived(
	done
		? highlight(code, language.split(/\s/)[0]?.toLowerCase() ?? "")
		: undefined,
);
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

<style>
pre {
	overflow-x: auto;
	padding: var(--spacing-2) var(--spacing-2_5);
	border-radius: var(--radius-control);
	background: var(--color-chrome);
	font-family: var(--font-mono);
	font-size: var(--text-sm);
	line-height: var(--leading-tight);
	overflow-wrap: normal;
}
</style>
