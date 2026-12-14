<script lang="ts">
import { CircleX, LoaderCircle } from "@lucide/svelte";
import type { KbDocument } from "@yaa/contracts/kb";
import { Checkbox } from "@yaa/ui";
import { VirtualRows } from "@yaa/ui/scroll";
import { homePath, originName, shortDate } from "../format.ts";
import { kindIcon } from "./kind-icon.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import { loadOnSight } from "./load-on-sight.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A space's documents, newest first, drawn only near the view as `scroller`
// scrolls, and read further as it nears their end. A press previews one
// beside the list, Shift ticks the range to it, Ctrl ticks it; a double
// press opens it; right-click gives its menu.
let {
	knowledge,
	keys,
	scroller,
}: { knowledge: Knowledge; keys: SectionKeys; scroller: HTMLElement } =
	$props();

const press = (event: MouseEvent, document: KbDocument) => {
	if (event.shiftKey) knowledge.selection.extend(document.id);
	else if (event.ctrlKey || event.metaKey)
		knowledge.selection.toggle(document.id);
	else knowledge.focus(document.id);
};
</script>

{#if knowledge.documents.length > 0}
	<div class="row head" aria-hidden="true">
		<span></span><span></span><span>Title</span><span>Source</span
		><span>Date</span><span>Tags</span>
	</div>
	<VirtualRows
		rows={knowledge.documents}
		key={(document) => String(document.id)}
		{scroller}
	>
		{#snippet row(document)}
			{@const Kind = kindIcon(document.kind)}
			{@const ticked = knowledge.selection.has(document.id)}
			<div
				class="yaa-row row"
				class:ticked
				class:focused={knowledge.focused === document.id}
				{@attach keys.documentMenu(document)}
			>
				<span class="box">
					<Checkbox
						checked={ticked}
						label={`Select ${document.title}`}
						onchange={() => knowledge.selection.toggle(document.id)}
					/>
				</span>
				<button
					type="button"
					class="pick"
					tabindex="-1"
					aria-pressed={knowledge.focused === document.id}
					onclick={(event) => press(event, document)}
					ondblclick={() => knowledge.openDocument(document.id)}
				>
					<span class="icon"><Kind size={14} /></span>
					<span class="title">{document.title}</span>
					<span
						class="where"
						title={document.sourceUri === null
							? undefined
							: homePath(document.sourceUri)}
					>
						{originName(document)}
					</span>
					<span class="date">
						{#if document.status === "processing"}
							<span class="running"><LoaderCircle size={13} /> processing</span>
						{:else if document.status === "failed"}
							<span class="failed" title={document.error ?? undefined}
								><CircleX size={13} /> failed</span
							>
						{:else}
							{shortDate(document.date ?? document.addedAt, Date.now())}
						{/if}
					</span>
					<span class="tags"
						>{#each document.tags as tag (tag.name)}
							<span class="tag">{tag.name}</span>
						{/each}</span
					>
				</button>
			</div>
		{/snippet}
	</VirtualRows>
	{#if knowledge.documents.length < knowledge.total}
		<p class="empty" {@attach loadOnSight(knowledge.loadMore)}>
			Reading more documents…
		</p>
	{/if}
{:else if knowledge.spaceFilters.active}
	<p class="empty">No document here matches the filters.</p>
{:else}
	<p class="empty">
		No documents yet. Drop files here, or use Add to bring in files, a folder or
		a project's issues.
	</p>
{/if}

<style>
/* The row's cells after the box sit in the row's grid. */
.pick {
	display: contents;
	color: inherit;
	text-align: left;
}
.row {
	display: grid;
	grid-template-columns:
		var(--spacing-4) var(--spacing-4) minmax(0, 3fr) minmax(0, 1fr)
		var(--spacing-short-field) minmax(0, 1.5fr);
	align-items: center;
	gap: var(--spacing-2_5);
	width: 100%;
	min-height: var(--spacing-row);
	padding: var(--spacing-1_5) var(--spacing-3_5);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	text-align: left;
	cursor: default;
}
.head {
	font-size: var(--text-xs);
}
.row:not(.head) {
	border-radius: var(--radius-control);
}
.row.ticked {
	background: var(--color-selection);
	color: var(--color-text-soft);
}
.row.focused {
	outline: 1px solid var(--color-accent);
	outline-offset: -1px;
}
.box,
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
	white-space: nowrap;
}
.running,
.failed {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-state-running);
}
.failed {
	color: var(--color-state-error);
}
.tags {
	display: flex;
	gap: var(--spacing-1);
	overflow: hidden;
}
.tag {
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-chip);
	font-size: var(--text-2xs);
	white-space: nowrap;
}
.empty {
	margin: 0;
	padding: var(--spacing-3) var(--spacing-3_5);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
