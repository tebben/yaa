<script lang="ts">
import BookOpen from "@lucide/svelte/icons/book-open";
import Copy from "@lucide/svelte/icons/copy";
import ExternalLink from "@lucide/svelte/icons/external-link";
import FileText from "@lucide/svelte/icons/file-text";
import Pin from "@lucide/svelte/icons/pin";
import { IconButton } from "@yaa/ui";
import {
	type RecallItem,
	recallBody,
	recallText,
	recallWhere,
} from "./citations.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// One recalled passage or fact: its number, what it is, where it is from and
// two lines of its text. A press shows it in the Knowledge section; the
// buttons that show on hover show it there too, open a passage's original,
// or copy it with its token.
let {
	item,
	number,
	view,
}: { item: RecallItem; number: number | undefined; view: TranscriptView } =
	$props();

const text = $derived(recallBody(item));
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
		<span class={["kind", item.kind]}>
			{#if item.kind === "fact"}
				<Pin size={16} />
			{:else}
				<FileText size={16} />
			{/if}
		</span>
		<span class="body">
			<span class="line">
				<span class="title">{item.title}</span>
				<span class="where">{recallWhere(item)}</span>
			</span>
			<span class="text">{text}</span>
		</span>
	</button>
	<span class="actions">
		<IconButton
			icon={BookOpen}
			label="Show in Knowledge"
			size="row"
			onclick={() => view.openRecall(item)}
		/>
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
	position: relative;
	display: flex;
	align-items: flex-start;
	border-top: 1px solid var(--color-border);
}
.row:hover,
.row:focus-within {
	background: var(--color-raised);
}
.open {
	display: flex;
	flex: 1;
	align-items: flex-start;
	gap: var(--spacing-3);
	min-width: 0;
	padding: var(--spacing-2_5) var(--spacing-3);
	text-align: left;
}
.number {
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	min-width: var(--spacing-4_5);
	height: var(--spacing-4_5);
	margin-top: var(--spacing-0_5);
	border-radius: var(--radius-chip);
	background: var(--color-selection);
	color: var(--color-accent);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.kind {
	display: flex;
	flex: none;
	margin-top: var(--spacing-0_5);
}
.kind.fact {
	color: var(--color-tone-orange);
}
.kind.passage {
	color: var(--color-tone-blue);
}
.body {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	min-width: 0;
}
.line {
	display: flex;
	align-items: baseline;
	gap: var(--spacing-2);
	min-width: 0;
}
.title {
	flex: none;
	max-width: 60%;
	overflow: hidden;
	color: var(--color-text);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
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
	font-size: var(--text-sm);
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
}
.actions {
	position: absolute;
	top: var(--spacing-2);
	right: var(--spacing-2);
	display: none;
	gap: var(--spacing-0_5);
	border-radius: var(--radius-control);
	background: var(--color-raised);
}
.row:hover .actions,
.row:focus-within .actions {
	display: flex;
}
</style>
