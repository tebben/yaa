<script lang="ts">
import type { OverlayProps } from "@yaa/plugin-api/ui";
import { Pane } from "@yaa/ui";
import { untrack } from "svelte";
import { keepFocus } from "./keep-focus.svelte.ts";
import SearchResults from "./SearchResults.svelte";
import SearchToggles from "./SearchToggles.svelte";
import { createSearch } from "./search.svelte.ts";
import { createSearchPreview } from "./search-preview.svelte.ts";

let { overlay }: OverlayProps = $props();
// An overlay keeps its context for as long as it is open.
const context = untrack(() => overlay);
const search = createSearch(context);
const preview = createSearchPreview(context, search);

const counter = $derived.by(() => {
	const { results } = search;
	if (results?.kind !== "matches") return undefined;
	return results.truncated
		? `${results.matches.length}+`
		: String(results.matches.length);
});
</script>

<div class="search" {@attach keepFocus(search.setField)}>
	<Pane title="Search">
		{#snippet actions()}
			<SearchToggles {search} keysFor={context.commands.keysFor} />
		{/snippet}
		<div class="query">
			<span class="prompt" aria-hidden="true">&gt;</span>
			<input
				aria-label="Search in files"
				spellcheck="false"
				autocomplete="off"
				bind:value={() => search.text, (text) => (search.text = text)}
			>
			{#if counter !== undefined}
				<span class="counter">{counter}</span>
			{/if}
		</div>
		<SearchResults {search} />
	</Pane>
	<Pane title={preview.title}>
		{#if preview.problem}
			<p class="note">{preview.problem}</p>
		{/if}
		<div
			class={["code", { hidden: !search.match || preview.problem }]}
			{@attach preview.attach}
		></div>
	</Pane>
</div>

<style>
.search {
	display: grid;
	flex: 1;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	grid-template-rows: minmax(0, 1fr);
	gap: var(--spacing-panel-gap);
}

.query {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}

.prompt {
	font-family: var(--font-mono);
	color: var(--color-accent);
}

input {
	flex: 1;
	min-width: 0;
	padding: var(--spacing-2) 0;
	border: none;
	outline: none;
	background: transparent;
	font-family: var(--font-mono);
	color: var(--color-text);
}

.counter {
	font-size: var(--text-sm);
	color: var(--color-text-muted);
}

.code {
	flex: 1;
	min-height: 0;
}

.hidden {
	visibility: hidden;
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
}

.code :global(.search-match) {
	background: var(--color-accent-soft);
}

.code :global(.search-match.selected) {
	background: var(--color-focus);
}

.code :global(.search-line) {
	background: var(--color-selection);
}
</style>
