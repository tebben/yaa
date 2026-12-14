<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Library from "@lucide/svelte/icons/library";
import type { KbRecall } from "@yaa/contracts/agent-events";
import { recallSummary } from "./citations.ts";
import RecallRow from "./RecallRow.svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What the knowledge base gave the agent for a search or a read: what it
// searched or read, then a card with how many facts and passages from which
// spaces, and each with the number the chat cites it by. The first few show;
// the rest fold away.
let { recall, view }: { recall: KbRecall; view: TranscriptView } = $props();

const SHOWN = 3;
let open = $state(false);
const shown = $derived(open ? recall.items : recall.items.slice(0, SHOWN));
const folded = $derived(recall.items.length - SHOWN);
const query = $derived(recall.query);
</script>

<div class="recall">
	<p class="lead">
		<Library size={14} />
		<span class="muted"
			>{query === null ? "Read from knowledge" : "Searched knowledge"}</span
		>
		{#if query !== null}
			<span class="query">“{query}”</span>
		{:else if recall.items[0] !== undefined}
			<span class="query">{recall.items[0].title}</span>
		{/if}
	</p>
	<section class="card" aria-label={recallSummary(recall.items)}>
		<header class="head">
			<Library size={13} />
			<span class="summary">{recallSummary(recall.items)}</span>
			{#if query !== null}
				<button
					type="button"
					class="search"
					onclick={() => view.openSearch(query)}
				>
					Open in Search
				</button>
			{/if}
		</header>
		{#each shown as item, index (index)}
			<RecallRow {item} number={view.citations[item.token]?.number} {view} />
		{/each}
		{#if folded > 0}
			<button
				type="button"
				class="more"
				aria-expanded={open}
				onclick={() => {
					open = !open;
				}}
			>
				{#if open}
					<ChevronDown size={13} />
					Fewer
				{:else}
					<ChevronRight size={13} />
					{folded} more
				{/if}
			</button>
		{/if}
	</section>
</div>

<style>
.recall {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}
.lead {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
	margin: 0;
	color: var(--color-tone-cyan);
	font-size: var(--text-sm);
}
.muted {
	flex: none;
	color: var(--color-text-muted);
}
.query {
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.card {
	overflow: hidden;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.summary {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.search {
	flex: none;
	color: var(--color-accent);
}
.search:hover {
	text-decoration: underline;
}
.more {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	width: 100%;
	padding: var(--spacing-1_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: left;
}
.more:hover {
	color: var(--color-text);
}
</style>
