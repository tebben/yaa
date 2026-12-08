<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Folder from "@lucide/svelte/icons/folder";
import { FileIcon, FilePath, Icon } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { Row } from "./file-tree.ts";

let {
	row,
	current,
	folderIcons = false,
	onfocus,
	onclick,
	ondblclick,
	menu,
}: {
	row: Row;
	current: boolean;
	folderIcons?: boolean;
	onfocus: () => void;
	onclick: (event: MouseEvent) => void;
	ondblclick?: () => void;
	// Its context menu.
	menu: Attachment<HTMLElement>;
} = $props();

const letters = {
	modified: "M",
	added: "A",
	renamed: "R",
	untracked: "U",
	conflicted: "!",
} as const;
</script>

<button
	type="button"
	class={[
		"row yaa-row",
		row.status ?? row.changed,
		{ "yaa-row-selected": current, ignored: row.ignored },
	]}
	style:--depth={row.depth}
	aria-expanded={row.folder ? row.expanded : undefined}
	title={row.path}
	data-path={row.path}
	data-focus-entry={current ? "" : undefined}
	{onfocus}
	{onclick}
	{ondblclick}
	{@attach menu}
>
	{#if row.folder}
		<span class="icon">
			<Icon icon={row.expanded ? ChevronDown : ChevronRight} />
		</span>
		{#if folderIcons}
			<span class="icon">
				<Icon icon={Folder} />
			</span>
		{/if}
	{:else}
		{#if folderIcons && !row.positions}
			<span class="icon"></span>
		{/if}
		<span class="icon">
			<FileIcon path={row.path} />
		</span>
	{/if}
	<span class="name">
		{#if row.positions}
			<FilePath path={row.path} positions={row.positions} />
		{:else}
			{row.label}
		{/if}
	</span>
	{#if row.status}
		<span class="mark" title={row.status}>{letters[row.status]}</span>
	{:else if row.changed}
		<span class="mark dot" title="Has changes"></span>
	{/if}
</button>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	width: 100%;
	height: var(--spacing-row);
	padding-right: var(--spacing-3);
	padding-left: calc(var(--spacing-3) + var(--depth) * var(--spacing-4));
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
	outline: none;
}

.row::before {
	content: "";
	position: absolute;
	top: 0;
	bottom: 0;
	left: calc(var(--spacing-3) + var(--spacing-3_5) / 2);
	width: calc(var(--depth) * var(--spacing-4));
	background-image: repeating-linear-gradient(
		to right,
		var(--color-border) 0 1px,
		transparent 1px var(--spacing-4)
	);
	pointer-events: none;
}

.row:hover,
.row:focus-visible,
.row.yaa-row-selected {
	color: var(--color-text);
}

.icon {
	display: flex;
	flex: none;
	width: var(--spacing-3_5);
	color: var(--color-text-muted);
}

.icon :global(svg) {
	width: 100%;
	height: var(--spacing-3_5);
}

.name {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.mark {
	flex: none;
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}

.dot {
	width: var(--spacing-1_5);
	height: var(--spacing-1_5);
	border-radius: 50%;
	background: currentColor;
}

.ignored,
.ignored:hover {
	color: var(--color-text-muted);
}

.modified .mark {
	color: var(--color-state-attention);
}

.added .mark,
.untracked .mark {
	color: var(--color-state-done);
}

.renamed .mark {
	color: var(--color-state-running);
}

.conflicted .mark,
.deleted .mark {
	color: var(--color-state-error);
}
</style>
