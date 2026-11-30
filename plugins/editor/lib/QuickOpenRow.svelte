<script lang="ts">
import { Highlight } from "@yaa/ui";
import { positionSpans, sliceSpans } from "@yaa/ui/highlight";
import FinderRow from "./FinderRow.svelte";

// A file Go to file found: its name, then the folder it is in.
let {
	path,
	positions,
	selected,
	onselect,
	onopen,
}: {
	path: string;
	// The characters of the path that matched.
	positions: readonly number[];
	selected: boolean;
	onselect: () => void;
	onopen: () => void;
} = $props();

const start = $derived(path.lastIndexOf("/") + 1);
const spans = $derived(positionSpans(positions));
</script>

<FinderRow {path} title={path} {selected} {onselect} {onopen}>
	<span class="name">
		<Highlight
			text={path.slice(start)}
			spans={sliceSpans(spans, start, path.length)}
		/>
	</span>
	{#if start > 0}
		<span class="folder">
			<Highlight
				text={path.slice(0, start - 1)}
				spans={sliceSpans(spans, 0, start - 1)}
			/>
		</span>
	{/if}
</FinderRow>

<style>
.name {
	flex: none;
	/* A very long file name still leaves the folder some room. */
	max-width: 70%;
	overflow: hidden;
	text-overflow: ellipsis;
}

.folder {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	color: var(--color-text-muted);
}
</style>
