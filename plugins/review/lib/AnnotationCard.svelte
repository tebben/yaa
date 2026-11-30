<script lang="ts">
import type { Annotation } from "@yaa/contracts/annotations";
import AnnotationActions from "./AnnotationActions.svelte";
import AnnotationEditor from "./AnnotationEditor.svelte";
import DeleteQuestion from "./DeleteQuestion.svelte";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// One annotation, with what can be done with it.
let {
	review,
	annotation,
}: { review: ReviewPanelController; annotation: Annotation } = $props();

const LABELS = { open: "Open", sent: "Sent", resolved: "Resolved" };
const resolved = $derived(annotation.state === "resolved");
const place = $derived.by(() => {
	const { path, startLine, source } = annotation;
	const name = path.slice(path.lastIndexOf("/") + 1);
	return `${name}:${startLine} (${source === "worktree" ? "new" : "old"})`;
});
</script>

<div class={["card", { resolved }]}>
	<button
		class="show"
		type="button"
		title={`${annotation.path}:${annotation.startLine}`}
		data-annotation={annotation.id}
		onclick={(event) =>
			// A key press makes a click without a click count.
			review.show(annotation, event.detail === 0)}
		ondblclick={() => review.show(annotation, true, true)}
	>
		<span class="head">
			<span class="place">{place}</span>
			<span class={["state", annotation.stale ? "stale" : annotation.state]}>
				{LABELS[annotation.state]}{annotation.stale ? ", stale" : ""}
			</span>
		</span>
		{#if review.editing !== annotation.id}
			<span class="text">{annotation.text}</span>
		{/if}
	</button>
	{#if review.editing === annotation.id}
		<AnnotationEditor {review} />
	{:else if review.deleting === annotation.id}
		<DeleteQuestion {review} id={annotation.id} />
	{:else}
		<div class="actions">
			<AnnotationActions {review} {annotation} />
		</div>
	{/if}
</div>

<style>
.card {
	position: relative;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
}

.card:hover,
.card:focus-within {
	background: var(--color-hover);
}

.show {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	width: 100%;
	padding: var(--spacing-2) var(--spacing-2_5);
	text-align: left;
	outline-color: var(--color-focus);
}

.head {
	display: flex;
	gap: var(--spacing-2);
	justify-content: space-between;
	font-size: var(--text-sm);
}

.place {
	overflow: hidden;
	color: var(--color-accent);
	font-family: var(--font-mono);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.state {
	flex: none;
}

.state.open {
	color: var(--color-state-attention);
}

.state.sent {
	color: var(--color-state-running);
}

.state.resolved {
	color: var(--color-state-done);
}

.state.stale {
	color: var(--color-state-error);
}

.text {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}

.resolved .text {
	color: var(--color-text-muted);
}

/* Under the state, over the text's end, while the card is pointed at. */
.actions {
	position: absolute;
	right: var(--spacing-1);
	bottom: var(--spacing-1);
	display: none;
	border-radius: var(--radius-control);
	background: var(--color-raised);
}

.card:hover .actions,
.card:focus-within .actions {
	display: flex;
}
</style>
