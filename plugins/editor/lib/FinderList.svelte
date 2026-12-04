<script lang="ts" generics="Item">
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";
import { VList, type VListHandle } from "virtua/svelte";

// What a finder found, as a virtualized list that keeps the selected row in
// view.
let {
	label,
	items,
	selected,
	key,
	attach,
	row,
}: {
	label: string;
	items: Item[];
	selected: number;
	key: (item: Item) => string;
	// For a list that takes focus, so plain keys move through it.
	attach?: Attachment<HTMLElement>;
	row: Snippet<[Item, number]>;
} = $props();

let list = $state<VListHandle>();
// A new result is rendered before it is scrolled to.
$effect(() => {
	if (items.length > 0) list?.scrollToIndex(selected, { align: "nearest" });
});
</script>

<div
	class="list"
	role="listbox"
	aria-label={label}
	tabindex="-1"
	{@attach attach}
>
	<VList bind:this={list} data={items} getKey={key} style="height: 100%">
		{#snippet children(item, index)}
			{@render row(item, index)}
		{/snippet}
	</VList>
</div>

<style>
.list {
	flex: 1;
	min-height: 0;
	padding: var(--spacing-1) 0;
	outline: none;
}

/* Where j and k move the selection. */
.list:focus :global([aria-selected="true"])::after {
	outline: 1px solid var(--color-focus);
	outline-offset: -1px;
}
</style>
