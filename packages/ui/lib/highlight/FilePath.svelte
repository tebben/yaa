<script lang="ts">
import Highlight from "./Highlight.svelte";
import { positionSpans, sliceSpans } from "./highlight-parts.ts";

// A file in a list of matches: its name, then the folder it is in, with the
// characters of the path that matched marked.
let { path, positions }: { path: string; positions: readonly number[] } =
	$props();

const start = $derived(path.lastIndexOf("/") + 1);
const spans = $derived(positionSpans(positions));
</script>

<span class="flex min-w-0 flex-1 gap-2 whitespace-nowrap">
	<!-- The folder gives way first, so the name shows whole where it can. -->
	<span class="max-w-full shrink-0 truncate">
		<Highlight
			text={path.slice(start)}
			spans={sliceSpans(spans, start, path.length)}
		/>
	</span>
	{#if start > 0}
		<span class="min-w-0 truncate text-text-muted">
			<Highlight
				text={path.slice(0, start - 1)}
				spans={sliceSpans(spans, 0, start - 1)}
			/>
		</span>
	{/if}
</span>
