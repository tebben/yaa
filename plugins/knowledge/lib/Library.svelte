<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import type { Place } from "../format.ts";
import DocTable from "./DocTable.svelte";
import FactTable from "./FactTable.svelte";
import FilterChips from "./FilterChips.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import LibraryFoot from "./LibraryFoot.svelte";
import LibraryHead from "./LibraryHead.svelte";
import ProcessingStrip from "./ProcessingStrip.svelte";
import SearchResults from "./SearchResults.svelte";
import SourceBar from "./SourceBar.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// The left of a space: its search field and the ways to add, how far
// processing is or the source shown, the filter chips, then the table, or
// the search results while there is a query, and its foot.
let {
	knowledge,
	keys,
	place,
	space,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	place: Extract<Place, { kind: "space" | "search" }>;
	space: Space | undefined;
} = $props();

const view = $derived(place.kind === "space" ? place.view : undefined);
const source = $derived(
	view?.kind === "source" ? knowledge.sourceOf(view.source) : undefined,
);
const searching = $derived(place.query !== "");
</script>

<LibraryHead {knowledge} {keys} {space} query={place.query} />
{#if source !== undefined}
	<SourceBar {knowledge} {keys} {source} />
{:else if space !== undefined && !searching && view?.kind !== "facts"}
	<ProcessingStrip {knowledge} {space} />
{/if}
{#if searching}
	<SearchResults {knowledge} {keys} {space} />
{:else if view?.kind === "facts" && space !== undefined}
	<FactTable
		{knowledge}
		{space}
		fact={place.kind === "space" ? place.fact : null}
	/>
{:else if space !== undefined}
	<FilterChips {knowledge} {space} {source} />
	<DocTable {knowledge} {keys} {place} />
{:else}
	<p class="hint">Type to search all spaces</p>
{/if}
{#if space !== undefined || searching}
	<LibraryFoot
		{knowledge}
		{keys}
		paged={!searching && view?.kind !== "facts"}
		{source}
	/>
{/if}

<style>
.hint {
	flex: 1;
	margin: 0;
	padding: var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	text-align: center;
}
</style>
