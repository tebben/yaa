<script lang="ts">
import FileRow from "./FileRow.svelte";
import type { FilesPanelController } from "./files-panel.svelte.ts";

// The open folders scrolled past, held over the top of the list; a click
// closes one.
let { view }: { view: FilesPanelController } = $props();
</script>

{#if view.held.length > 0}
	<ul class="held" style:right="{view.gutter}px">
		{#each view.held as { row, top }, index (row.path)}
			<li style:--top={top} style:z-index={view.held.length - index}>
				<FileRow
					{row}
					current={row.path === view.current}
					folderIcons={view.showFolderIcons}
					onfocus={() => view.focused(row.path)}
					onclick={() => view.fold(row.path)}
					menu={view.menuOf(row)}
				/>
			</li>
		{/each}
	</ul>
{/if}

<style>
.held {
	position: absolute;
	top: 0;
	left: 0;
}

.held li {
	position: absolute;
	top: calc(var(--top) * var(--spacing-row));
	right: 0;
	left: 0;
	background: var(--color-surface);
}

/* A hairline under the held folders, outside the row's height. */
.held li:last-child {
	box-shadow: 0 1px 0 var(--color-border);
}
</style>
