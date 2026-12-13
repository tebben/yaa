<script lang="ts">
import { X } from "@lucide/svelte";
import type { Facets, KbSource } from "@yaa/contracts/kb";
import { kindName, languageName, SINCE, sinceName } from "../format.ts";
import Chip from "./Chip.svelte";
import type { Filters } from "./filters.svelte.ts";
import { sourceIcon } from "./source-icon.ts";

// Chips that narrow documents by date, kind, language, tag and source,
// offering the values the documents have, each with how many have it.
let {
	facets,
	filters,
	sources,
}: {
	facets: Facets;
	filters: Filters;
	sources: readonly KbSource[];
} = $props();

const picked = $derived(filters.selection);
</script>

<fieldset class="filters" aria-label="Filters">
	{#each SINCE as since (since)}
		<Chip
			pressed={picked.since === since}
			onclick={() => filters.setSince(since)}
			>{sinceName(since)}</Chip
		>
	{/each}
	{#if facets.kinds.length > 1}
		<span class="sep" aria-hidden="true"></span>
		{#each facets.kinds as { value, documents } (value)}
			<Chip
				pressed={picked.kinds.includes(value)}
				onclick={() => filters.toggleKind(value)}
				>{kindName(value)}<span class="n">{documents}</span></Chip
			>
		{/each}
	{/if}
	{#if facets.languages.length > 1}
		<span class="sep" aria-hidden="true"></span>
		{#each facets.languages as { value, documents } (value)}
			<Chip
				pressed={picked.languages.includes(value)}
				onclick={() => filters.toggleLanguage(value)}
				>{languageName(value)}<span class="n">{documents}</span></Chip
			>
		{/each}
	{/if}
	{#if facets.tags.length > 0}
		<span class="sep" aria-hidden="true"></span>
		{#each facets.tags as { value, documents } (value)}
			<Chip
				pressed={picked.tags.includes(value)}
				onclick={() => filters.toggleTag(value)}
				>#{value}<span class="n">{documents}</span></Chip
			>
		{/each}
	{/if}
	{#if facets.sources.length > 0}
		<span class="sep" aria-hidden="true"></span>
		{#each facets.sources as { value, documents } (value)}
			{@const source = sources.find((s) => s.id === value)}
			{#if source !== undefined}
				{@const Icon = sourceIcon(source)}
				<Chip
					pressed={picked.sources.includes(value)}
					onclick={() => filters.toggleSource(value)}
					><Icon size={12} />{source.name}<span class="n"
						>{documents}</span
					></Chip
				>
			{/if}
		{/each}
	{/if}
	{#if filters.active}
		<button type="button" class="clear" onclick={filters.clear}>
			<X size={12} /> Clear filters
		</button>
	{/if}
</fieldset>

<style>
.filters {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
}
.sep {
	width: 1px;
	height: var(--spacing-3_5);
	margin: 0 var(--spacing-1);
	background: var(--color-border-strong);
}
.n {
	color: var(--color-text-muted);
	font-variant-numeric: tabular-nums;
}
.clear {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-5);
	padding: 0 var(--spacing-2);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.clear:hover {
	color: var(--color-text);
}
</style>
