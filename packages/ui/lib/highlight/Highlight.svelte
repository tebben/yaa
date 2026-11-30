<script lang="ts">
import { highlightParts, type Span } from "./highlight-parts.ts";

// A text with the stretches that matched marked.
let { text, spans }: { text: string; spans: readonly Span[] } = $props();

const parts = $derived(highlightParts(text, spans));
</script>

<!-- One line, since a space between the parts would show. -->
{#each parts as part, index (index)}
	{#if part.marked}
		<mark class="bg-accent-soft text-accent">{part.text}</mark>
	{:else}
		{part.text}
	{/if}
{/each}
