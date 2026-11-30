<script lang="ts">
import type { TextMatch } from "@yaa/contracts/text-search";
import { Highlight } from "@yaa/ui";
import FinderRow from "./FinderRow.svelte";
import { shortPath } from "./search-rows.ts";

// The longest path a row shows before its middle folders are cut.
const PATH_LENGTH = 32;

let {
	match,
	selected,
	onselect,
	onopen,
}: {
	match: TextMatch;
	selected: boolean;
	onselect: () => void;
	onopen: () => void;
} = $props();
</script>

<FinderRow
	path={match.path}
	title="{match.path}:{match.line}:{match.column}"
	{selected}
	{onselect}
	{onopen}
>
	<span class="place">
		<span class="path">{shortPath(match.path, PATH_LENGTH)}</span>
		<span class="position">:{match.line}:{match.column}</span>
	</span>
	<span class="text">
		<Highlight text={match.excerpt} spans={match.highlights} />
	</span>
</FinderRow>

<style>
.place {
	display: flex;
	flex: none;
	/* A very long file name still leaves the line some room. */
	max-width: 50%;
}

.path {
	overflow: hidden;
	text-overflow: ellipsis;
	color: var(--color-text-soft);
}

.position {
	color: var(--color-text-muted);
}

.text {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	font-family: var(--font-mono);
	white-space: pre;
}
</style>
