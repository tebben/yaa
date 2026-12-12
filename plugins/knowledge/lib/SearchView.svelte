<script lang="ts">
import { Search } from "@lucide/svelte";
import { TextField } from "@yaa/ui";
import { count } from "../format.ts";
import Chip from "./Chip.svelte";
import FactResult from "./FactResult.svelte";
import KeysBar from "./KeysBar.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import PassageResult from "./PassageResult.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";
import ViewHead from "./ViewHead.svelte";

// One column of evidence: the query, the spaces to look in, then the facts
// and passages found (docs/spec/16-knowledge-base.md, Knowledge section).
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

const result = $derived(knowledge.result);
const detail = $derived(
	result === undefined
		? ""
		: `${count(result.facts.length, "fact", "facts")} · ${count(result.passages.length, "passage", "passages")} · ${Math.round(result.tookMs)} ms`,
);
</script>

<ViewHead title="Search" {detail} />
<div class="query">
	<TextField
		icon={Search}
		value={knowledge.query}
		placeholder="Search documents and facts"
		aria-label="Search the knowledge base"
		oninput={(event) => knowledge.setQuery(event.currentTarget.value)}
		onkeydown={keys.searchKeys}
		{@attach keys.searchField}
	/>
	<fieldset class="chips" aria-label="Spaces to search">
		<Chip
			pressed={knowledge.scope === undefined}
			onclick={() => knowledge.setScope(undefined)}
			>All spaces</Chip
		>
		{#each knowledge.spaces as space (space.id)}
			<Chip
				pressed={knowledge.scope === space.id}
				onclick={() => knowledge.setScope(space.id)}
				>{space.name}</Chip
			>
		{/each}
	</fieldset>
</div>
<div class="results" data-results>
	{#if result === undefined}
		<p class="empty">
			Type to search every space you keep. Quoted words match as a phrase.
		</p>
	{:else if knowledge.hits === 0}
		<p class="empty">Nothing matches “{knowledge.query}”.</p>
	{:else}
		{#if result.facts.length > 0}
			<h3 class="heading">Facts <span>{result.facts.length}</span></h3>
			{#each result.facts as hit, index (hit.fact.id)}
				<FactResult {hit} {knowledge} {index} />
			{/each}
		{/if}
		{#if result.passages.length > 0}
			<h3 class="heading">Passages <span>{result.passages.length}</span></h3>
			{#each result.passages as passage, index (passage.chunk)}
				<PassageResult
					{passage}
					{knowledge}
					index={result.facts.length + index}
				/>
			{/each}
		{/if}
	{/if}
</div>
<KeysBar
	keys={[
		{ keys: ["↑", "↓"], label: "move" },
		{ keys: ["Enter"], label: "open" },
		{ keys: keys.keys("knowledge.newFact"), label: "new fact" },
		{ keys: keys.keys("knowledge.search"), label: "search" },
	]}
/>

<style>
.query {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	width: 100%;
	max-width: var(--spacing-reading);
	margin: 0 auto;
	padding: var(--spacing-4) var(--spacing-4) var(--spacing-2);
}
.chips {
	display: flex;
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
}
.results {
	flex: 1;
	width: 100%;
	max-width: var(--spacing-reading);
	min-height: 0;
	margin: 0 auto;
	padding: 0 var(--spacing-4) var(--spacing-4);
	overflow-y: auto;
}
.heading {
	display: flex;
	gap: var(--spacing-1_5);
	margin: var(--spacing-3) 0 var(--spacing-2);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.empty {
	margin: var(--spacing-4) 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
