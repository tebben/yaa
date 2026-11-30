<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import Pencil from "@lucide/svelte/icons/pencil";
import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
import Trash from "@lucide/svelte/icons/trash-2";
import type { Annotation } from "@yaa/contracts/annotations";
import { IconButton } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// What can be done with one annotation.
let {
	review,
	annotation,
}: { review: ReviewPanelController; annotation: Annotation } = $props();
const resolved = $derived(annotation.state === "resolved");
</script>

<span class="buttons">
	<IconButton
		size="row"
		icon={Pencil}
		label="Edit"
		shortcut={review.keysFor("review.edit")}
		onclick={() => review.edit(annotation)}
	/>
	<IconButton
		size="row"
		icon={resolved ? RotateCcw : Check}
		label={resolved ? "Reopen" : "Resolve"}
		shortcut={review.keysFor("review.resolve")}
		onclick={() => review.toggleResolved(annotation)}
	/>
	<IconButton
		size="row"
		icon={Trash}
		label="Delete"
		shortcut={review.keysFor("review.delete")}
		onclick={() => review.askDelete(annotation)}
	/>
</span>

<style>
.buttons {
	display: flex;
	gap: var(--spacing-0_5);
}
</style>
