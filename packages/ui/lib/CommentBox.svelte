<script lang="ts">
import Button from "./Button.svelte";
import TextArea from "./TextArea.svelte";

// Where a comment on an issue is written; the button, or its key, posts it.
let {
	value = $bindable(""),
	busy,
	onpost,
}: { value?: string; busy: boolean; onpost: () => void } = $props();
</script>

<form
	class="comment"
	onsubmit={(event) => {
		event.preventDefault();
		onpost();
	}}
>
	<TextArea placeholder="Comment" aria-label="Comment" bind:value />
	<div class="foot">
		<Button
			type="submit"
			variant="primary"
			title="Ctrl Enter"
			disabled={busy || value.trim() === ""}
			>Comment</Button
		>
	</div>
</form>

<style>
.comment {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
.foot {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: var(--spacing-2);
}
</style>
