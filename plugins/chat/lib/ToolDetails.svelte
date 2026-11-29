<script lang="ts">
import Diff from "./Diff.svelte";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What a tool call produced: its text output and its diffs.
let {
	output,
	view,
}: {
	output: Extract<TranscriptItem, { kind: "tool" }>["output"];
	view: TranscriptView;
} = $props();
</script>

{#each output as part, index (index)}
	{#if part.type === "text"}
		<pre>{part.text}</pre>
	{:else if part.type === "diff"}
		<Diff {...part} {view} />
	{/if}
{/each}

<style>
pre {
	max-height: calc(var(--spacing-row) * 10);
	overflow: auto;
	padding: var(--spacing-2) var(--spacing-2_5);
	border-radius: var(--radius-control);
	background: var(--color-chrome);
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-2xs);
	line-height: var(--leading-tight);
}
</style>
