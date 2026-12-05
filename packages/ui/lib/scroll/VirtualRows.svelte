<script lang="ts" generics="T">
import type { Snippet } from "svelte";
import { Virtualizer } from "virtua/svelte";
import { offsetIn } from "./offset-in.ts";

// A list that renders only the rows near the view, as `ul` and `li`. It
// scrolls with `scroller`, which may hold more above and below it, such as
// other lists under sticky headings.
let {
	rows,
	key,
	scroller,
	keep,
	row,
}: {
	rows: readonly T[];
	key: (row: T) => string;
	scroller: HTMLElement;
	// The index of a row to keep rendered while scrolled away: the one with
	// focus keeps it, and keys can move focus to one before it is in view.
	keep?: number | undefined;
	row: Snippet<[row: T]>;
} = $props();

let start = $state(0);
// The first row stays as well, so a heading can scroll the list into view.
const mounted = $derived(keep === undefined || keep <= 0 ? [0] : [0, keep]);
</script>

<div {@attach offsetIn(scroller, (top) => (start = top))}>
	<Virtualizer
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
