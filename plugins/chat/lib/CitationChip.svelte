<script lang="ts">
import type { Citation } from "./citations.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// A knowledge base item an agent cited, as its number; hovering names it and
// a press shows it in the Knowledge section.
let { citation, view }: { citation: Citation; view: TranscriptView } = $props();

const item = $derived(citation.item);
const name = $derived(
	item.kind === "fact"
		? `Fact: ${item.title}`
		: `${item.title}${item.pageFrom === null ? "" : `, page ${item.pageFrom}`}`,
);
</script>

<button
	type="button"
	class="chip"
	title={`${name} · ${item.spaceName}`}
	aria-label={`Source ${citation.number}: ${name}`}
	onclick={() => view.openRecall(item)}
>
	{citation.number}
</button>

<style>
.chip {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: var(--spacing-4);
	height: var(--spacing-4);
	margin: 0 var(--spacing-0_5);
	padding: 0 var(--spacing-1);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	line-height: 1;
	vertical-align: text-top;
}
.chip:hover {
	border-color: var(--color-accent);
	color: var(--color-text);
}
</style>
