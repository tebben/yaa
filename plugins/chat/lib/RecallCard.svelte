<script lang="ts">
import BookOpen from "@lucide/svelte/icons/book-open";
import Pin from "@lucide/svelte/icons/pin";
import type { KbRecall } from "@yaa/contracts/agent-events";
import RecallRow from "./RecallRow.svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What the knowledge base gave the agent for a search or a read: each
// passage and fact with the number the chat cites it by.
let { recall, view }: { recall: KbRecall; view: TranscriptView } = $props();

const facts = $derived(recall.items.filter((item) => item.kind === "fact"));
const head = $derived(
	recall.query === null
		? "Read from the knowledge base"
		: `Knowledge base: “${recall.query}”`,
);
</script>

<section class="card" aria-label={head}>
	<header class="head">
		{#if facts.length === recall.items.length}
			<Pin size={14} />
		{:else}
			<BookOpen size={14} />
		{/if}
		<span class="title">{head}</span>
		<span class="count">{recall.items.length}</span>
	</header>
	{#each recall.items as item (item.token)}
		<RecallRow {item} number={view.citations[item.token]?.number} {view} />
	{/each}
</section>

<style>
.card {
	overflow: hidden;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-raised);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.count {
	font-variant-numeric: tabular-nums;
}
</style>
