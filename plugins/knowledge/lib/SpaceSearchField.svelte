<script lang="ts">
import { Search } from "@lucide/svelte";
import { Kbd, TextField } from "@yaa/ui";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// The search inside a space, in its header: its key while empty, and while
// searching how many results it found and how long that took. Escape
// empties it.
let {
	knowledge,
	keys,
	name,
	searching,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	name: string;
	searching: boolean;
} = $props();
</script>

<span class="search">
	<TextField
		icon={Search}
		value={knowledge.spaceQuery}
		placeholder={`Search ${name}`}
		aria-label={`Search ${name}`}
		oninput={(event) => knowledge.setSpaceQuery(event.currentTarget.value)}
		onkeydown={(event) => {
			if (event.key === "Escape" && knowledge.spaceQuery !== "") {
				event.preventDefault();
				event.stopPropagation();
				knowledge.setSpaceQuery("");
			}
		}}
		{@attach keys.spaceSearch}
	>
		{#snippet end()}
			{#if searching && knowledge.spaceResult !== undefined}
				{@const found = knowledge.spaceResult}
				<span class="found"
					>{found.facts.length + found.passages.length} ·
					{Math.round(found.tookMs)} ms</span
				>
			{:else}
				<Kbd keys={keys.keys("knowledge.search")} />
			{/if}
		{/snippet}
	</TextField>
</span>

<style>
.search {
	width: var(--spacing-field);
}
.found {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
</style>
