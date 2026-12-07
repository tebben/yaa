<script lang="ts">
import Search from "@lucide/svelte/icons/search";
import type { PanelProps } from "@yaa/plugin-api/ui";
import { ContextMenu, TextField } from "@yaa/ui";
import { VirtualRows } from "@yaa/ui/scroll";
import { untrack } from "svelte";
import FileEditForm from "./FileEditForm.svelte";
import FileRow from "./FileRow.svelte";
import { createFilesPanel } from "./files-panel.svelte.ts";
import HeldFolders from "./HeldFolders.svelte";

let { panel }: PanelProps = $props();
// A panel keeps its context for as long as it is open.
const view = createFilesPanel(untrack(() => panel));
const { files, edits } = view;
</script>

<div class="files" data-focus-entry-scope={edits.edit ? undefined : ""}>
	{#if view.filterShown}
		<form
			class="filter"
			onsubmit={(event) => {
				event.preventDefault();
				view.focusFirst();
			}}
			onfocusout={view.filterLeft}
		>
			<TextField
				icon={Search}
				placeholder="Filter"
				aria-label="Filter files"
				bind:value={() => view.query, (text) => (view.query = text)}
				{@attach view.field}
			/>
		</form>
	{/if}
	{#if edits.edit}
		<FileEditForm {edits} edit={edits.edit} />
	{/if}
	{#if files.problem}
		<p class="note problem">{files.problem}</p>
	{/if}
	<div class="tree">
		<ContextMenu label="File actions" items={view.menu} class="rows-menu">
			<div class="rows" style:--held={view.held.length} {@attach view.list}>
				{#if view.scroller}
					<VirtualRows
						rows={view.rows}
						key={(row) => row.path}
						scroller={view.scroller}
						keep={view.kept}
						onhandle={view.attachVirtual}
					>
						{#snippet row(row)}
							<FileRow
								{row}
								current={row.path === view.current}
								folderIcons={view.showFolderIcons}
								onfocus={() => view.focused(row.path)}
								oncontextmenu={(event) =>
									view.aim(row.path, event.currentTarget)}
								onclick={(event) =>
									// A key press makes a click without a click count.
									view.activate(
										row.path,
										event.detail === 0 ? "keys" : "mouse",
									)}
								ondblclick={() => view.activate(row.path, "double")}
							/>
						{/snippet}
					</VirtualRows>
				{/if}
			</div>
		</ContextMenu>
		<HeldFolders {view} />
	</div>
	{#if files.tree === undefined}
		{#if !files.problem}
			<p class="note">Listing files…</p>
		{/if}
	{:else if view.rows.length === 0}
		<p class="note">{view.filtering ? "Nothing matches." : "No files."}</p>
	{:else if view.truncated}
		<p class="note">More files match. Type more to narrow them.</p>
	{/if}
</div>

<style>
.files {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}

.filter {
	padding: var(--spacing-2) var(--spacing-3);
}

.tree {
	position: relative;
	display: flex;
	flex: 0 1 auto;
	flex-direction: column;
	min-height: 0;
}

.tree :global(.rows-menu) {
	display: flex;
	flex-direction: column;
	min-height: 0;
}

.rows {
	min-height: 0;
	overflow: auto;
	/* Scrolled to the end, the last row keeps a little space from the panel's
	   edge. */
	padding-bottom: var(--spacing-2);
	/* A row that takes focus scrolls clear of the held folders. */
	scroll-padding-top: calc(var(--held) * var(--spacing-row));
}

.note {
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-muted);
}

.problem {
	color: var(--color-state-error);
}
</style>
