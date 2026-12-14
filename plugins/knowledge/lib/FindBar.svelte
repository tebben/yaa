<script lang="ts">
import { ChevronDown, ChevronUp, Search, X } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import type { Find } from "./find.svelte.ts";

// Finds in the document shown: Enter goes to the next match, Shift Enter
// to the one before, Escape closes.
let { find, onclose }: { find: Find; onclose: () => void } = $props();
</script>

<search class="bar">
	<span class="icon"><Search size={14} /></span>
	<input
		type="text"
		aria-label="Find in the document"
		placeholder="Find"
		bind:value={() => find.query, (next) => (find.query = next)}
		{@attach (input) => input.focus()}
		onkeydown={(event) => {
			if (event.key === "Enter") {
				event.preventDefault();
				find.step(event.shiftKey ? -1 : 1);
			} else if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				onclose();
			}
		}}
	>
	{#if find.query !== ""}
		<span class="count"
			>{find.total === 0 ? "0" : `${find.index + 1} of ${find.total}`}</span
		>
	{/if}
	<IconButton
		icon={ChevronUp}
		label="Previous match"
		size="row"
		disabled={find.total === 0}
		onclick={() => find.step(-1)}
	/>
	<IconButton
		icon={ChevronDown}
		label="Next match"
		size="row"
		disabled={find.total === 0}
		onclick={() => find.step(1)}
	/>
	<IconButton icon={X} label="Close" size="row" onclick={onclose} />
</search>

<style>
.bar {
	position: absolute;
	top: var(--spacing-2);
	right: var(--spacing-4);
	z-index: 3;
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	width: var(--spacing-find-bar);
	height: calc(var(--spacing-control) + var(--spacing-2_5));
	padding: 0 var(--spacing-1_5) 0 var(--spacing-2_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-overlay);
	box-shadow: var(--shadow-overlay);
}
.icon {
	display: flex;
	color: var(--color-text-muted);
}
input {
	flex: 1;
	min-width: 0;
	border: 0;
	outline: 0;
	background: transparent;
	color: var(--color-text);
	font: inherit;
	font-size: var(--text-sm);
}
.count {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}
</style>
