<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";
import { Button } from "@yaa/ui";
import { untrack } from "svelte";
import AnnotationCard from "./AnnotationCard.svelte";
import { createReviewPanel } from "./review-panel.svelte.ts";

let { panel }: PanelProps = $props();
const review = createReviewPanel(untrack(() => panel));
</script>

<section class="review" aria-label="Review">
	<ul {@attach review.attachList}>
		{#each review.annotations as annotation (annotation.id)}
			<li><AnnotationCard {review} {annotation} /></li>
		{/each}
	</ul>
	{#if review.loaded && review.annotations.length === 0}
		<p class="note">
			No annotations. Select lines in the editor and annotate them.
		</p>
	{/if}
	{#if review.problem}
		<p class="note problem" role="alert">{review.problem}</p>
	{/if}
	<div class="send">
		<Button
			variant="primary"
			disabled={review.sending || review.openCount === 0}
			onclick={review.send}
		>
			Send {review.openCount} open to chat
		</Button>
	</div>
</section>

<style>
.review {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}

ul {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-2);
	min-height: 0;
	overflow: auto;
	padding: var(--spacing-3);
}

.note {
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

.problem {
	color: var(--color-state-error);
}

.send {
	display: flex;
	flex-direction: column;
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
</style>
