<script lang="ts">
import FinderList from "./FinderList.svelte";
import SearchRow from "./SearchRow.svelte";
import type { SearchController } from "./search.svelte.ts";

// The matching lines, or why there are none.
let { search }: { search: SearchController } = $props();
</script>

{#if search.results?.kind === "invalid" || search.results?.kind === "failed"}
	<p class="problem" role="alert">{search.results.message}</p>
{:else if search.results && search.matches.length === 0}
	<p class="empty">No matches</p>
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

<style>
.empty,
.problem {
	padding: var(--spacing-2) var(--spacing-3);
}

.empty {
	color: var(--color-text-muted);
}

.problem {
	overflow: auto;
	font-family: var(--font-mono);
	font-size: var(--text-sm);
	white-space: pre-wrap;
	color: var(--color-state-error);
}
</style>
