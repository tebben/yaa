<script lang="ts">
import { FileIcon } from "@yaa/ui";
import type { Snippet } from "svelte";

// One row of a finder's list: the file's icon, then what was found in it.
let {
	path,
	title,
	selected,
	onselect,
	onopen,
	children,
}: {
	path: string;
	title: string;
	selected: boolean;
	onselect: () => void;
	onopen: () => void;
	children: Snippet;
} = $props();
</script>

<!-- Keys reach rows through the popup's commands, so none takes a tab stop. -->
<button
	type="button"
	class="row"
	role="option"
	tabindex="-1"
	aria-selected={selected}
	{title}
	onclick={onselect}
	ondblclick={onopen}
>
	<FileIcon {path} class="icon" />
	{@render children()}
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
</style>
