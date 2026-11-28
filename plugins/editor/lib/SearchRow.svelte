<script lang="ts">
import type { TextMatch } from "@yaa/contracts/text-search";
import { FileIcon } from "@yaa/ui";
import { highlightParts, shortPath } from "./search-rows.ts";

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

const parts = $derived(highlightParts(match.excerpt, match.highlights));
</script>

<!-- Keys reach rows through the popup's commands, so none takes a tab stop. -->
<button
	type="button"
	class="row"
	role="option"
	tabindex="-1"
	aria-selected={selected}
	title="{match.path}:{match.line}:{match.column}"
	onclick={onselect}
	ondblclick={onopen}
>
	<FileIcon path={match.path} class="icon" />
	<span class="place">
		<span class="path">{shortPath(match.path, PATH_LENGTH)}</span>
		<span class="position">:{match.line}:{match.column}</span>
	</span>
	<span class="text">
		{#each parts as part, index (index)}
			{#if part.marked}
				<mark>{part.text}</mark>
			{:else}
				{part.text}
			{/if}
		{/each}
	</span>
</button>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	height: var(--spacing-row);
	padding: 0 var(--spacing-3);
	border: none;
	background: transparent;
	text-align: left;
	color: var(--color-text);
	font-size: var(--text-sm);
	white-space: nowrap;
	cursor: pointer;
}

.row:hover {
	background: var(--color-hover);
}

.row[aria-selected="true"] {
	background: var(--color-selection);
}

.row :global(.icon) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.place {
	display: flex;
	flex: none;
	/* A very long file name still leaves the line some room. */
	max-width: 60%;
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

mark {
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
</style>
