<script lang="ts">
import MessageSquare from "@lucide/svelte/icons/message-square";
import Square from "@lucide/svelte/icons/square";
import SquareCheck from "@lucide/svelte/icons/square-check";
import { type Annotation, authorName } from "@yaa/contracts/annotations";
import { axisTitle, placeLabel } from "@yaa/contracts/review-report";
import { Icon } from "@yaa/ui";
import FindingCard from "./FindingCard.svelte";
import { isPublished } from "./review-list.ts";
import type { ReviewPanelController } from "./review-panel.svelte.ts";
import WeightIcon from "./WeightIcon.svelte";

// A row: what kind and the title, then under it the axis and the place,
// and where the agent is with it. Unread shows a dot. Selected, it unfolds
// into its card.
let {
	panel,
	annotation,
	file,
}: {
	panel: ReviewPanelController;
	annotation: Annotation;
	// Under its file, the place is the lines alone.
	file: boolean;
} = $props();
const STATUS = {
	queued: "Queued",
	fixing: "Fixing…",
	verifying: "Verifying…",
	unconfirmed: "Not confirmed",
	sent: "Sent",
};
const selected = $derived(panel.selected === annotation.id);
const place = $derived.by(() => {
	const label = placeLabel(annotation);
	if (annotation.anchor.scope !== "lines") {
		return file ? "" : label.slice(label.lastIndexOf("/") + 1);
	}
	return file
		? `line ${label.slice(label.lastIndexOf(":") + 1)}`
		: label.slice(label.lastIndexOf("/") + 1);
});
const kind = $derived(
	annotation.finding
		? axisTitle[annotation.finding.axis]
		: authorName(annotation.author),
);
const ticking = $derived(panel.publishing !== undefined);
const done = $derived(
	annotation.state === "resolved" ||
		annotation.state === "dismissed" ||
		isPublished(annotation),
);
const status = $derived(panel.statusOf(annotation));
const agreed = $derived(annotation.finding?.agreedBy ?? []);
</script>

<div class={["item", { selected }]}>
	<button
		type="button"
		class={["row yaa-row", { done }]}
		data-annotation={annotation.id}
		aria-expanded={selected}
		onclick={(event) => {
			if (ticking) panel.pick(annotation.id);
			else if (event.detail === 0) panel.open(annotation, true);
			else panel.select(annotation);
		}}
		ondblclick={() => panel.open(annotation, true)}
		{@attach panel.menuOf(annotation)}
	>
		{#if annotation.unread}
			<span class="dot" title="New"></span>
		{/if}
		<span class="lead">
			{#if ticking && panel.publishable.includes(annotation)}
				<Icon
					icon={panel.publishing?.picked.has(annotation.id)
						? SquareCheck
						: Square}
					class="size-3.5"
				/>
			{:else}
				<WeightIcon {annotation} />
			{/if}
		</span>
		<span class="title">
			{annotation.title ?? annotation.text.split("\n")[0]}
		</span>
		<span class="facts">
			<span class="where">
				<span>{kind}</span>
				{#if place !== ""}
					<span class="place">{place}</span>
				{/if}
			</span>
			{#if agreed.length > 0}
				<span class="agreed" title="Agreed by {agreed.join(", ")}">agreed</span>
			{/if}
			{#if annotation.replies.length > 0}
				<span class="replies" title="Replies">
					<Icon icon={MessageSquare} class="size-3" />
					{annotation.replies.length}
				</span>
			{/if}
			{#if status !== undefined}
				<span class={["status", status]}>{STATUS[status]}</span>
			{/if}
		</span>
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
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	column-gap: var(--spacing-2);
	row-gap: var(--spacing-0_5);
	align-items: center;
	width: 100%;
	padding: var(--spacing-1_5) var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
	outline: none;
}

.row:hover,
.row:focus-visible,
.item.selected > .row {
	color: var(--color-text);
}

.dot {
	position: absolute;
	top: var(--spacing-3);
	left: var(--spacing-1);
	width: var(--spacing-1);
	height: var(--spacing-1);
	border-radius: 50%;
	background: var(--color-accent);
}

.lead {
	display: inline-flex;
}

.title {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.row.done .title {
	color: var(--color-text-muted);
}

.item.selected > .row .title {
	font-weight: var(--font-weight-medium);
	white-space: normal;
}

.facts {
	display: flex;
	grid-column: 2;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.where {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.place {
	font-family: var(--font-mono);
}

.place::before {
	content: "·";
	margin-inline-end: var(--spacing-1);
	font-family: var(--font-sans);
}

.agreed {
	flex: none;
	color: var(--color-state-done);
}

.replies {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-0_5);
}

.status {
	flex: none;
	color: var(--color-state-running);
}

.status.unconfirmed {
	color: var(--color-state-attention);
}
</style>
