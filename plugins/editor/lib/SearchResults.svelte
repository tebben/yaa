<script lang="ts">
import FinderList from "./FinderList.svelte";
import FinderNote from "./FinderNote.svelte";
import SearchRow from "./SearchRow.svelte";
import type { SearchController } from "./search.svelte.ts";

// The matching lines, or why there are none.
let { search }: { search: SearchController } = $props();
</script>

{#if search.results?.kind === "invalid" || search.results?.kind === "failed"}
	<FinderNote problem>{search.results.message}</FinderNote>
{:else if search.results && search.matches.length === 0}
	<FinderNote>No matches</FinderNote>
{:else}
	<FinderList
		label="Matches"
		items={search.matches}
		selected={search.selected}
		key={(match) => `${match.line} ${match.path}`}
		attach={search.attachList}
	>
		{#snippet row(match, index)}
			<SearchRow
				{match}
				selected={index === search.selected}
				onselect={() => search.select(index)}
				onopen={() => search.open(index)}
			/>
		{/snippet}
	</FinderList>
{/if}
