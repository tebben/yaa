<script lang="ts">
import BulkBar from "./BulkBar.svelte";
import DocumentPreview from "./DocumentPreview.svelte";
import DocumentTable from "./DocumentTable.svelte";
import FilterBar from "./FilterBar.svelte";
import KeysBar from "./KeysBar.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A space's documents: the filters, or what to do with those ticked, then
// the list, with the one picked previewed beside it.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: string } = $props();

let scroller = $state<HTMLElement>();
</script>

<div class="documents" class:previewing={knowledge.preview !== undefined}>
	<div class="list">
		{#if knowledge.selection.any}
			<BulkBar {knowledge} {keys} {space} />
		{:else}
			<div class="filters">
				<FilterBar
					facets={knowledge.facets}
					filters={knowledge.spaceFilters}
					sources={knowledge.sources.filter((source) => source.space === space)}
				/>
			</div>
		{/if}
		<div class="scroll" bind:this={scroller}>
			{#if scroller}
				<DocumentTable {knowledge} {keys} {scroller} />
			{/if}
		</div>
		<KeysBar
			keys={[
				{ keys: keys.keys("knowledge.tick"), label: "select" },
				{ keys: ["Shift", "↑", "↓"], label: "extend" },
				{ keys: keys.keys("knowledge.selectAll"), label: "all matching" },
				{ keys: keys.keys("knowledge.open"), label: "open" },
				{ keys: keys.keys("knowledge.original"), label: "original" },
				{ keys: keys.keys("knowledge.delete"), label: "delete" },
				{ keys: keys.keys("knowledge.clear"), label: "clear" },
			]}
		/>
	</div>
	{#if knowledge.preview !== undefined}
		<DocumentPreview {knowledge} content={knowledge.preview} />
	{/if}
</div>

<style>
.documents {
	display: grid;
	flex: 1;
	grid-template-columns: minmax(0, 1fr);
	min-height: 0;
}
.documents.previewing {
	grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
}
.list {
	display: flex;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
}
.filters {
	flex: none;
	padding: var(--spacing-2) var(--spacing-3_5);
	border-bottom: 1px solid var(--color-border);
}
.scroll {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
}
</style>
