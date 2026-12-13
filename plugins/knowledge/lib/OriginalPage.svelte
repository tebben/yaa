<script lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/svelte";
import type { KbDocument } from "@yaa/contracts/kb";
import { IconButton } from "@yaa/ui";
import type { DocumentViewState } from "./document-view.svelte.ts";

// The original beside the text, at the page being read: the KB draws it, and
// the arrows turn its pages.
let { view, document }: { view: DocumentViewState; document: KbDocument } =
	$props();

const last = $derived(document.pages ?? 1);
</script>

<aside class="original" aria-label="Original">
	<div class="bar">
		<IconButton
			icon={ChevronLeft}
			label="Previous page"
			disabled={view.page <= 1}
			onclick={() => view.showPage(document, view.page - 1)}
		/>
		<span class="page">Page {view.page} of {last}</span>
		<IconButton
			icon={ChevronRight}
			label="Next page"
			disabled={view.page >= last}
			onclick={() => view.showPage(document, view.page + 1)}
		/>
	</div>
	{#if view.problem !== undefined}
		<p class="note error">{view.problem}</p>
	{:else if view.image === undefined}
		<p class="note">Drawing page {view.page}…</p>
	{:else}
		<img
			class="image"
			src={view.image}
			alt={`Page ${view.page} of ${document.title}`}
		>
	{/if}
</aside>

<style>
.original {
	position: sticky;
	top: 0;
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	min-width: 0;
}
.bar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.page {
	font-variant-numeric: tabular-nums;
}
.image {
	width: 100%;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-text);
}
.note {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
.error {
	color: var(--color-state-error);
}
</style>
