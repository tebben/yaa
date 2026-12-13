<script lang="ts">
import { RefreshCw, X } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { homePath, sourceNote } from "../format.ts";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import { sourceIcon } from "./source-icon.ts";

// The sources that feed a space, folders, a project's issues or change
// requests and plugins' sources: each with how many documents it gave, when
// it was last read or why that failed, to read again or to stop following.
let { knowledge, space }: { knowledge: Knowledge; space: string } = $props();

const followed = $derived(
	knowledge.sources.filter((source) => source.space === space),
);
</script>

{#if followed.length > 0}
	<Group title="Sources" detail={String(followed.length)}>
		{#each followed as source (source.id)}
			{@const Icon = sourceIcon(source)}
			<div class="row">
				<span class="icon"><Icon size={14} /></span>
				<span class="text">
					<span
						class={["name", source.kind === "folder" && "path"]}
						title={source.kind === "folder" ? source.ref : source.name}
						>{source.kind === "folder"
							? homePath(source.ref)
							: source.name}</span
					>
					{#if source.error !== null}
						<span class="note failed">{source.error}</span>
					{:else}
						<span class="note">{sourceNote(source, Date.now())}</span>
					{/if}
				</span>
				<IconButton
					icon={RefreshCw}
					label="Read it again"
					size="row"
					onclick={() => void knowledge.syncSource(source.id)}
				/>
				<IconButton
					icon={X}
					label="Stop following it; its documents stay"
					size="row"
					onclick={() => void knowledge.removeSource(source.id)}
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
.name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.path {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.failed {
	color: var(--color-state-error);
}
</style>
