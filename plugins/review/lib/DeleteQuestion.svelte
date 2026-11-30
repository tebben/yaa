<script lang="ts">
import { Button } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// The question before an annotation is deleted.
let { review, id }: { review: ReviewPanelController; id: string } = $props();

const focus: Attachment<HTMLElement> = (node) => {
	node.querySelector("button")?.focus({ focusVisible: true });
};
</script>

<div
	class="question"
	role="alertdialog"
	aria-label="Delete annotation"
	{@attach focus}
>
	<p>Delete this annotation?</p>
	<Button onclick={() => review.remove(id)}>Delete</Button>
	<Button variant="ghost" onclick={review.cancel}>Cancel</Button>
</div>

<style>
.question p {
	/* On a line of its own, above the buttons. */
	flex-basis: 100%;
}

.question {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	padding: 0 var(--spacing-2_5) var(--spacing-2);
	font-size: var(--text-sm);
}
</style>
