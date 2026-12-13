<script lang="ts">
import { ListOrdered, Search } from "@lucide/svelte";
import { IconButton, TextField } from "@yaa/ui";
import { count } from "../format.ts";
import Chip from "./Chip.svelte";
import FactResult from "./FactResult.svelte";
import FilterBar from "./FilterBar.svelte";
import KeysBar from "./KeysBar.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import Page from "./Page.svelte";
import PassageResult from "./PassageResult.svelte";
import SearchHint from "./SearchHint.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// One column of evidence: the query, the spaces to look in and filters,
// then the facts and passages found (docs/spec/16-knowledge-base.md, Knowledge section).
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

const result = $derived(knowledge.result);
const totals = $derived(
	`${count(
		knowledge.spaces.reduce((n, s) => n + s.documents, 0),
		"document",
		"documents",
	)} and ${count(knowledge.facts.length, "fact", "facts")} in ${count(knowledge.spaces.length, "space", "spaces")}`,
);
const detail = $derived(
	result === undefined
		? `across ${totals}`
		: `${count(result.facts.length, "fact", "facts")} · ${count(result.passages.length, "passage", "passages")} · ${result.semantic ? "by meaning and keywords" : "by keywords"}${result.reranked ? ", reranked" : ""} · ${Math.round(result.tookMs)} ms`,
);
</script>

<Page title="Search" description={detail} wide>
	{#snippet actions()}
		<IconButton
			icon={ListOrdered}
			label="Show where each passage ranked"
			pressed={knowledge.showRanks}
			onclick={knowledge.toggleRanks}
		/>
	{/snippet}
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
		<FilterBar
			facets={knowledge.facets}
			filters={knowledge.searchFilters}
			sourceName={knowledge.sourceName}
		/>
	</div>
	<div class="results" data-results>
		{#if result === undefined}
			<SearchHint {knowledge} />
		{:else if knowledge.hits === 0}
			<p class="hint">Nothing matches “{knowledge.query}”.</p>
		{:else}
			{#if result.facts.length > 0}
				<h2 class="heading">Facts <span>{result.facts.length}</span></h2>
				{#each result.facts as hit, index (hit.fact.id)}
					<FactResult {hit} {knowledge} {index} />
				{/each}
			{/if}
			{#if result.passages.length > 0}
				<h2 class="heading">Passages <span>{result.passages.length}</span></h2>
				{#each result.passages as passage, index (passage.chunk)}
					<PassageResult
						{passage}
						{knowledge}
						{keys}
						index={result.facts.length + index}
					/>
				{/each}
			{/if}
		{/if}
	</div>
	{#snippet foot()}
		<KeysBar
			keys={[
				{ keys: ["↑", "↓"], label: "move" },
				{ keys: ["Enter"], label: "open" },
				{ keys: keys.keys("knowledge.back"), label: "back from a document" },
				{ keys: keys.keys("knowledge.newFact"), label: "new fact" },
				{ keys: keys.keys("knowledge.search"), label: "search" },
			]}
		/>
	{/snippet}
</Page>

<style>
.query {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}
.chips {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
}
.heading {
	display: flex;
	gap: var(--spacing-1_5);
	margin: var(--spacing-1) 0 var(--spacing-2);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.hint {
	margin: 0;
	padding: var(--spacing-3) var(--spacing-3_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
</style>
