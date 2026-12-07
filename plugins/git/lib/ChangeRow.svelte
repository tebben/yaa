<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import Folder from "@lucide/svelte/icons/folder";
import Minus from "@lucide/svelte/icons/minus";
import Plus from "@lucide/svelte/icons/plus";
import Undo from "@lucide/svelte/icons/undo-2";
import type { GitSection } from "@yaa/contracts/worktree-files";
import { FileIcon, Icon, IconButton } from "@yaa/ui";
import ChangeMark from "./ChangeMark.svelte";
import { type ChangeRow, compactFolder } from "./change-rows.ts";
import type { GitPanelController } from "./git-panel.svelte.ts";

// A changed file, or a folder of them, with what can be done with it.
let {
	git,
	section,
	row,
}: { git: GitPanelController; section: GitSection; row: ChangeRow } = $props();
const move = $derived(section === "staged" ? "Unstage" : "Stage");
const title = $derived(
	!row.folder && row.originalPath !== undefined
		? `${row.originalPath} → ${row.path}`
		: row.path,
);

const activate = (event: MouseEvent) => {
	if (row.folder) git.toggleFolder(section, row.path);
	// A key press makes a click without a click count.
	else git.open(section, row.path, event.detail === 0);
};
</script>

<div
	class={[
		"row yaa-row yaa-row-focus-within",
		{
			folder: row.folder,
			deleted: !row.folder && row.status === "deleted",
		},
	]}
	style:--depth={row.depth + 1}
>
	<button
		class="path"
		type="button"
		{title}
		aria-expanded={row.folder ? row.open : undefined}
		data-section={section}
		data-path={row.path}
		onclick={activate}
		oncontextmenu={(event) => git.aim(section, row, event.currentTarget)}
		ondblclick={() => {
			if (!row.folder) git.open(section, row.path, true, true);
		}}
	>
		{#if row.folder}
			<span class="icon">
				<Icon icon={row.open ? ChevronDown : ChevronRight} class="size-3.5" />
			</span>
			<span class="icon"><Icon icon={Folder} class="size-3.5" /></span>
		{:else}
			{#if git.tree}
				<span class="icon"></span>
			{/if}
			<span class="icon"><FileIcon path={row.path} class="size-3.5" /></span>
		{/if}
		<span class="name">{row.label}</span>
		{#if !row.folder && row.directory}
			<span class="directory">{compactFolder(row.directory)}</span>
		{/if}
	</button>
	<span class="actions">
		<IconButton
			size="row"
			icon={Undo}
			label={`Discard ${section} changes to ${row.path}`}
			disabled={git.busy}
			onclick={() => git.askDiscard(section, row.paths)}
		/>
		<IconButton
			size="row"
			icon={section === "staged" ? Minus : Plus}
			label={`${move} ${row.path}`}
			disabled={git.busy}
			onclick={() =>
				section === "staged" ? git.unstage(row.paths) : git.stage(row.paths)}
		/>
	</span>
	<ChangeMark status={row.folder ? undefined : row.status} />
</div>

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-row);
	padding-right: var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	scroll-margin-top: var(--scroll-top, 0);
	scroll-margin-bottom: var(--scroll-bottom, 0);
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
.row:focus-within {
	color: var(--color-text);
}

.path {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-1_5);
	align-self: stretch;
	min-width: 0;
	padding-right: var(--spacing-1);
	padding-left: calc(var(--spacing-3) + var(--depth) * var(--spacing-4));
	text-align: left;
	white-space: nowrap;
	outline: none;
	scroll-margin-top: var(--scroll-top, 0);
	scroll-margin-bottom: var(--scroll-bottom, 0);
}

.icon {
	display: flex;
	flex: none;
	width: var(--spacing-3_5);
	color: var(--color-text-muted);
}

/* The name keeps its room: the folder after it gives way first. */
.name,
.directory {
	overflow: hidden;
	text-overflow: ellipsis;
}

.name {
	flex: 0 1 auto;
	min-width: 0;
	color: var(--color-text);
}

.folder .name,
.deleted .name {
	color: inherit;
}

.directory {
	flex: 1 1000 0;
	min-width: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.actions {
	display: none;
	gap: var(--spacing-0_5);
}

.row:hover .actions,
.row:focus-within .actions {
	display: flex;
}

.deleted .name {
	text-decoration: line-through;
}
</style>
