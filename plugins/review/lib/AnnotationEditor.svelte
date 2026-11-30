<script lang="ts">
import { Button, TextArea } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// A comment being changed.
let { review }: { review: ReviewPanelController } = $props();

const focus: Attachment<HTMLElement> = (node) => node.focus();
</script>

<form
	class="edit"
	onsubmit={(event) => {
		event.preventDefault();
		review.save();
	}}
>
	<TextArea aria-label="Comment" bind:value={review.text} {@attach focus} />
	<div class="answers">
		<Button type="submit" disabled={review.text.trim() === ""}>Save</Button>
		<Button variant="ghost" onclick={review.cancel}>Cancel</Button>
	</div>
</form>

<style>
.edit {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: 0 var(--spacing-2_5) var(--spacing-2);
}

.answers {
	display: flex;
	gap: var(--spacing-2);
}
</style>
