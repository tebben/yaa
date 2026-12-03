<script lang="ts">
import Square from "@lucide/svelte/icons/square";
import SquareCheck from "@lucide/svelte/icons/square-check";
import type { Annotation } from "@yaa/contracts/annotations";
import { placeLabel } from "@yaa/contracts/review-report";
import { Icon } from "@yaa/ui";
import FindingCard from "./FindingCard.svelte";
import type { ReviewPanelController } from "./review-panel.svelte.ts";
import WeightIcon from "./WeightIcon.svelte";

// A row: what kind, the title, where, how many replies; unread with a dot.
// Selected, it unfolds into its card.
let {
	panel,
	annotation,
	file,
}: {
	panel: ReviewPanelController;
	annotation: Annotation;
	// Grouped by file, the place is the line alone.
	file: boolean;
} = $props();
const selected = $derived(panel.selected === annotation.id);
const place = $derived.by(() => {
	const label = placeLabel(annotation);
	return file && annotation.anchor.scope === "lines"
		? label.slice(label.lastIndexOf(":") + 1)
		: label.slice(label.lastIndexOf("/") + 1);
});
const ticking = $derived(panel.publishing !== undefined);
const done = $derived(
	annotation.state === "resolved" || annotation.state === "dismissed",
);
// Waiting for the review chat's turn, or sent to it to fix.
const status = $derived(
	panel.review?.queued.includes(annotation.id)
		? "queued"
		: annotation.state === "sent"
			? "sent"
			: undefined,
);
</script>

<div class={["item", { selected }]}>
	<button
		type="button"
		class={["row", { done }]}
		data-annotation={annotation.id}
		aria-expanded={selected}
		onclick={(event) => {
			if (ticking) panel.pick(annotation.id);
			else if (event.detail === 0) panel.open(annotation, true);
			else panel.select(annotation);
		}}
		ondblclick={() => panel.open(annotation, true)}
	>
		{#if annotation.unread}
			<span class="dot" title="New"></span>
		{/if}
		{#if ticking && panel.publishable.includes(annotation)}
			<Icon
				icon={panel.publishing?.picked.has(annotation.id)
					? SquareCheck
					: Square}
				class="size-3.5 shrink-0"
			/>
		{/if}
		<WeightIcon {annotation} />
		<span class="title"
			>{annotation.title ?? annotation.text.split("\n")[0]}</span
		>
		{#if annotation.finding?.agreedBy && annotation.finding.agreedBy.length > 0}
			<span
				class="agreed"
				title="Agreed by {annotation.finding.agreedBy.join(", ")}"
			>
				agreed
			</span>
		{/if}
		<span class="place">{place}</span>
		{#if status !== undefined}
			<span class="status">{status}</span>
		{/if}
		{#if annotation.replies.length > 0}
			<span class="replies">{annotation.replies.length}</span>
		{/if}
		{#if annotation.number !== undefined}
			<span class="num">#{annotation.number}</span>
		{/if}
	</button>
	{#if selected && !ticking}
		<FindingCard {panel} {annotation} />
	{/if}
</div>

<style>
.item {
	border: 1px solid transparent;
	border-radius: var(--radius-control);
}

.item.selected {
	margin-block: var(--spacing-1);
	border-color: var(--color-border-strong);
	border-radius: var(--radius-panel);
	background: var(--color-raised);
}

.row {
	position: relative;
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	height: var(--spacing-row);
	padding: 0 var(--spacing-3);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
	outline: none;
}

.row:hover,
.row:focus-visible {
	background: var(--color-hover);
	color: var(--color-text);
}

.item.selected > .row {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}

.dot {
	position: absolute;
	left: var(--spacing-1);
	width: var(--spacing-1);
	height: var(--spacing-1);
	border-radius: 50%;
	background: var(--color-accent);
}

.status {
	flex: none;
	color: var(--color-accent);
	font-size: var(--text-3xs);
}

.agreed {
	flex: none;
	color: var(--color-state-done);
	font-size: var(--text-3xs);
}

.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.row.done .title {
	color: var(--color-text-muted);
	text-decoration: line-through;
}

.place {
	flex: none;
	max-width: 40%;
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-3xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.replies {
	flex: none;
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}

.num {
	flex: none;
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-chip);
	background: var(--color-chrome);
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-3xs);
}
</style>
