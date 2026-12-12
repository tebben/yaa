<script lang="ts">
import { CircleX, LoaderCircle } from "@lucide/svelte";
import type { KbDocument } from "@yaa/contracts/kb";
import { shortDate } from "../format.ts";
import { kindIcon } from "./kind-icon.ts";

// A space's documents, newest first: open one to read and edit it.
let {
	documents,
	onopen,
}: { documents: readonly KbDocument[]; onopen(id: number): void } = $props();

const home = (path: string) =>
	path.replace(/^\/home\/[^/]+|^\/Users\/[^/]+/, "~");
const where = (document: KbDocument) =>
	document.sourceUri === null
		? "pasted"
		: home(document.sourceUri.replace(/^file:\/\//, ""));
</script>

<div class="table">
	{#each documents as document (document.id)}
		{@const Kind = kindIcon(document.kind)}
		<button
			type="button"
			class="yaa-row row"
			onclick={() => onopen(document.id)}
		>
			<Kind size={14} />
			<span class="title">{document.title}</span>
			<span class="where" title={where(document)}>{where(document)}</span>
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
					<CircleX size={14} class="failed" aria-label="failed" />
				{/if}
			</span>
		</button>
	{:else}
		<p class="empty">
			No documents yet. Drop files here, or add files or a folder above.
		</p>
	{/each}
</div>

<style>
.row {
	display: grid;
	grid-template-columns: var(--spacing-4) minmax(0, 3fr) minmax(0, 2fr) var(
			--spacing-short-field
		) minmax(0, 1fr) var(--spacing-4);
	align-items: center;
	gap: var(--spacing-2_5);
	width: 100%;
	height: var(--spacing-control);
	padding: 0 var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	text-align: left;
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
.status :global(.failed) {
	color: var(--color-state-error);
}
.empty {
	margin: var(--spacing-3) var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
