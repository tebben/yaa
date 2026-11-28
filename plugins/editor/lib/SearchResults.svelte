<script lang="ts">
import { VList, type VListHandle } from "virtua/svelte";
import SearchRow from "./SearchRow.svelte";
import type { SearchController } from "./search.svelte.ts";

// The matching lines, or why there are none.
let { search }: { search: SearchController } = $props();

let list = $state<VListHandle>();
// A new result is rendered before it is scrolled to.
$effect(() => {
	if (search.matches.length > 0) {
		list?.scrollToIndex(search.selected, { align: "nearest" });
	}
});
</script>

{#if search.results?.kind === "invalid" || search.results?.kind === "failed"}
	<p class="problem" role="alert">{search.results.message}</p>
{:else if search.results && search.matches.length === 0}
	<p class="empty">No matches</p>
{:else}
	<div
		class="matches"
		role="listbox"
		aria-label="Matches"
		tabindex="-1"
		{@attach search.attachList}
	>
		<VList
			bind:this={list}
			data={search.matches}
			getKey={(match) => `${match.line} ${match.path}`}
			style="height: 100%"
		>
			{#snippet children(match, index)}
				<SearchRow
					{match}
					selected={index === search.selected}
					onselect={() => search.select(index)}
					onopen={() => search.open(index)}
				/>
			{/snippet}
		</VList>
	</div>
{/if}

<style>
.matches {
	flex: 1;
	min-height: 0;
	padding: var(--spacing-1) 0;
	outline: none;
}

/* Where j and k move the selection. */
.matches:focus :global([aria-selected="true"]) {
	outline: 1px solid var(--color-focus);
	outline-offset: -1px;
}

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
