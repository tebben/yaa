<script lang="ts">
import Copy from "@lucide/svelte/icons/copy";
import ExternalLink from "@lucide/svelte/icons/external-link";
import { IconButton } from "@yaa/ui";
import { type RecallItem, recallText } from "./citations.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// One recalled passage or fact: its number, where it is from and the start
// of its text. A press shows it in the Knowledge section; a passage can open
// its original, and either can be copied with its token.
let {
	item,
	number,
	view,
}: { item: RecallItem; number: number | undefined; view: TranscriptView } =
	$props();

const where = $derived.by(() => {
	if (item.kind === "fact") return `Fact · ${item.spaceName}`;
	const page =
		item.pageFrom === null
			? []
			: [
					item.pageTo === null || item.pageTo === item.pageFrom
						? `p. ${item.pageFrom}`
						: `pp. ${item.pageFrom}–${item.pageTo}`,
				];
	return [item.spaceName, ...item.headingPath, ...page].join(" · ");
});
const text = $derived(item.kind === "fact" ? item.body : item.text);
</script>

<div class="row">
	<button
		type="button"
		class="open"
		data-nav
		title="Show in Knowledge"
		onclick={() => view.openRecall(item)}
	>
		<span class="number">{number ?? ""}</span>
		<span class="body">
			<span class="title">{item.title}</span>
			<span class="where">{where}</span>
			<span class="text">{text}</span>
		</span>
	</button>
	<span class="actions">
		{#if item.kind === "passage"}
			<IconButton
				icon={ExternalLink}
				label="Open the original"
				size="row"
				onclick={() => view.openRecall(item, true)}
			/>
		{/if}
		<IconButton
			icon={Copy}
			label="Copy with its source"
			size="row"
			onclick={() => view.copyText(recallText(item))}
		/>
	</span>
</div>

<style>
.row {
	display: flex;
	align-items: flex-start;
	border-top: 1px solid var(--color-border);
}
.open {
	display: flex;
	flex: 1;
	gap: var(--spacing-2_5);
	min-width: 0;
	padding: var(--spacing-2) var(--spacing-3);
	text-align: left;
}
.open:hover,
.open:focus-visible {
	background: var(--color-hover);
}
.number {
	flex: none;
	min-width: var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.body {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	min-width: 0;
}
.title {
	overflow: hidden;
	color: var(--color-text);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.where {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.text {
	display: -webkit-box;
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}
.actions {
	display: flex;
	flex: none;
	gap: var(--spacing-0_5);
	padding: var(--spacing-1_5) var(--spacing-2) 0 0;
}
</style>
