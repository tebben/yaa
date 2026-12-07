<script lang="ts" generics="T">
import type { Snippet } from "svelte";
import { Virtualizer, type VirtualizerHandle } from "virtua/svelte";
import { offsetIn } from "./offset-in.ts";
import type { VirtualRowsAlign, VirtualRowsHandle } from "./virtual-rows.ts";

// A list that renders only the rows near the view, as `ul` and `li`. It
// scrolls with `scroller`, which may hold more above and below it, such as
// other lists under sticky headings.
let {
	rows,
	key,
	scroller,
	keep,
	onhandle,
	row,
}: {
	rows: readonly T[];
	key: (row: T) => string;
	scroller: HTMLElement;
	// The index of a row to keep rendered while scrolled away: the one with
	// focus keeps it, and keys can move focus to one before it is in view.
	keep?: number | undefined;
	onhandle?: ((handle: VirtualRowsHandle) => (() => void) | void) | undefined;
	row: Snippet<[row: T]>;
} = $props();

let start = $state(0);
let virtualizer = $state<VirtualizerHandle>();
// The first row stays as well, so a heading can scroll the list into view.
const mounted = $derived(keep === undefined || keep <= 0 ? [0] : [0, keep]);

$effect(() => {
	if (onhandle === undefined) return;
	return onhandle({
		scrollToIndex(index: number, align: VirtualRowsAlign = "nearest") {
			virtualizer?.scrollToIndex(index, { align });
		},
	});
});
</script>

<div {@attach offsetIn(scroller, (top) => (start = top))}>
	<Virtualizer
		bind:this={virtualizer}
		data={rows}
		getKey={key}
		scrollRef={scroller}
		startMargin={start}
		keepMounted={mounted}
		as="ul"
		item="li"
	>
		{#snippet children(item: T)}
			{@render row(item)}
		{/snippet}
	</Virtualizer>
</div>
