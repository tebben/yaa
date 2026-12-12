<script lang="ts">
import { Folder, FolderSync, RefreshCw, X } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { count, homePath, shortDate } from "../format.ts";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// The folders that feed a space: each with how many documents it gave and
// when it was last read, to read again or to stop following.
let { knowledge, space }: { knowledge: Knowledge; space: string } = $props();

const folders = $derived(
	knowledge.sources.filter((source) => source.space === space),
);
</script>

{#if folders.length > 0}
	<Group title="Folders" detail={String(folders.length)}>
		{#each folders as folder (folder.id)}
			<div class="row">
				<span class="icon"
					>{#if folder.mode === "watch"}
						<FolderSync size={14} />
					{:else}
						<Folder size={14} />
					{/if}</span
				>
				<span class="text">
					<span class="path" title={folder.path}>{homePath(folder.path)}</span>
					<span class="note"
						>{folder.mode === "watch" ? "Kept in sync" : "Read once"} ·
						{count(
							folder.documents,
							"document",
							"documents",
						)}{folder.syncedAt === null
							? ""
							: ` · read ${shortDate(folder.syncedAt, Date.now())}`}</span
					>
				</span>
				<IconButton
					icon={RefreshCw}
					label="Read it again"
					size="row"
					onclick={() => void knowledge.syncSource(folder.id)}
				/>
				<IconButton
					icon={X}
					label="Stop following it; its documents stay"
					size="row"
					onclick={() => void knowledge.removeSource(folder.id)}
				/>
			</div>
		{/each}
	</Group>
{/if}

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	padding: var(--spacing-2) var(--spacing-2) var(--spacing-2) var(--spacing-3_5);
}
.icon {
	display: flex;
	color: var(--color-text-muted);
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}
.path {
	overflow: hidden;
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
