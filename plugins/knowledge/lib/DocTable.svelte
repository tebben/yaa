<script lang="ts">
import { ChevronDown } from "@lucide/svelte";
import { Checkbox } from "@yaa/ui";
import type { Place } from "../format.ts";
import DocRow from "./DocRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A page of the space's documents as a table: Name, Source and Added, with
// Kind and Tags too when it is wide and without Source when it is narrow.
// Only the rows scroll. Ticks show once one is ticked.
let {
	knowledge,
	keys,
	place,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	place: Extract<Place, { kind: "space" | "search" }>;
} = $props();

const library = $derived(knowledge.library);
let width = $state(0);
const layout = $derived(
	width >= 900 ? "wide" : width < 440 ? "narrow" : "normal",
);
const ticking = $derived(library.selection.any);
const columns = $derived(
	[
		ticking ? "var(--spacing-3_5)" : "",
		"var(--spacing-4)",
		"minmax(0, 1fr)",
		layout === "wide" ? "110px 220px" : "",
		layout === "narrow" ? "" : layout === "wide" ? "260px" : "120px",
		layout === "wide" ? "90px" : layout === "narrow" ? "44px" : "62px",
	]
		.filter((part) => part !== "")
		.join(" "),
);
const all = $derived(
	library.selection.everything ||
		(library.documents.length > 0 &&
			library.documents.every((row) => library.selection.has(row.id))),
);
</script>

<div class="table" style:--columns={columns} bind:clientWidth={width}>
	<div class="row head">
		{#if ticking}
			<Checkbox
				checked={all}
				label="Select all"
				onchange={(on) =>
					on ? library.selection.all() : library.selection.clear()}
			/>
		{/if}
		<span></span>
		<span>Name</span>
		{#if layout === "wide"}
			<span>Kind</span><span>Tags</span>
		{/if}
		{#if layout !== "narrow"}
			<span>Source</span>
		{/if}
		<span class="sorted">Added <ChevronDown size={12} /></span>
	</div>
	<div class="rows">
		{#each library.documents as document (document.id)}
			<DocRow
				{knowledge}
				{keys}
				{document}
				{layout}
				{ticking}
				shown={place.shown?.document === document.id}
			/>
		{:else}
			<p class="none">No documents</p>
		{/each}
	</div>
</div>

<style>
.table {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
}
.row {
	display: grid;
	grid-template-columns: var(--columns);
	column-gap: var(--spacing-2_5);
	align-items: center;
}
.head {
	flex: none;
	height: calc(var(--spacing-row) + var(--spacing-1_5));
	padding: 0 var(--spacing-3_5);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.sorted {
	display: flex;
	align-items: center;
	gap: var(--spacing-0_5);
	color: var(--color-text-soft);
}
.rows {
	flex: 1;
	min-height: 0;
	padding: var(--spacing-1) 0;
	overflow: hidden auto;
}
.none {
	margin: 0;
	padding: var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
