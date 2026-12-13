<script lang="ts">
import { CircleX, LoaderCircle } from "@lucide/svelte";
import { VirtualRows } from "@yaa/ui/scroll";
import { homePath, lastPart, shortDate } from "../format.ts";
import { kindIcon } from "./kind-icon.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import { loadOnSight } from "./load-on-sight.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A space's documents, newest first, drawn only near the view as `scroller`
// scrolls, and read further as it nears their end: open one to read and
// edit it, or right-click it for its menu.
let {
	knowledge,
	keys,
	scroller,
}: { knowledge: Knowledge; keys: SectionKeys; scroller: HTMLElement } =
	$props();
</script>

{#if knowledge.documents.length > 0}
	<div class="row head" aria-hidden="true">
		<span></span><span>Title</span><span>Source</span><span>Date</span
		><span>Tags</span><span></span>
	</div>
	<VirtualRows
		rows={knowledge.documents}
		key={(document) => String(document.id)}
		{scroller}
	>
		{#snippet row(document)}
			{@const Kind = kindIcon(document.kind)}
			<button
				type="button"
				class="yaa-row row"
				onclick={() => knowledge.openDocument(document.id)}
				{@attach keys.documentMenu(document)}
			>
				<span class="icon"><Kind size={14} /></span>
				<span class="title">{document.title}</span>
				<span
					class="where"
					title={document.sourceUri === null
						? undefined
						: homePath(document.sourceUri)}
				>
					{document.sourceUri === null
						? "pasted"
						: lastPart(document.sourceUri)}
				</span>
				<span class="date"
					>{shortDate(document.date ?? document.addedAt, Date.now())}</span
				>
				<span class="tags"
					>{#each document.tags as tag (tag)}
						<span class="tag">{tag}</span>
					{/each}</span
				>
				<span class="status">
					{#if document.status === "processing"}
						<LoaderCircle size={14} aria-label="processing" />
					{/if}
					{#if document.status === "failed"}
						<span class="failed"
							><CircleX size={14} aria-label="failed" /></span
						>
					{/if}
				</span>
			</button>
		{/snippet}
	</VirtualRows>
	{#if knowledge.documents.length < knowledge.total}
		<p class="empty" {@attach loadOnSight(knowledge.loadMore)}>
			Reading more documents…
		</p>
	{/if}
{:else}
	<p class="empty">
		No documents yet. Drop files here, or add files or a folder above.
	</p>
{/if}

<style>
.row {
	display: grid;
	grid-template-columns: var(--spacing-4) minmax(0, 3fr) minmax(0, 2fr) var(
			--spacing-short-field
		) minmax(0, 1fr) var(--spacing-4);
	align-items: center;
	gap: var(--spacing-2_5);
	width: 100%;
	min-height: var(--spacing-row);
	padding: var(--spacing-1_5) var(--spacing-3_5);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	text-align: left;
}
.head {
	font-size: var(--text-xs);
}
.icon {
	display: flex;
}
.title {
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.where {
	overflow: hidden;
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.date {
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.tags {
	display: flex;
	gap: var(--spacing-1);
	overflow: hidden;
}
.tag {
	padding: 0 var(--spacing-1_5);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	font-size: var(--text-2xs);
}
.failed {
	display: flex;
	color: var(--color-state-error);
}
.empty {
	margin: 0;
	padding: var(--spacing-3) var(--spacing-3_5);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
