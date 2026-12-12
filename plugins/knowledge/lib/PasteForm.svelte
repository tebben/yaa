<script lang="ts">
import { Button, TextArea, TextField } from "@yaa/ui";

// Text to keep as a document of its own, such as notes from a call.
let {
	onsave,
	oncancel,
}: { onsave(title: string, text: string): void; oncancel(): void } = $props();

let title = $state("");
let text = $state("");
</script>

<form
	class="paste"
	onsubmit={(event) => {
		event.preventDefault();
		if (title.trim() !== "" && text.trim() !== "") onsave(title.trim(), text);
	}}
>
	<TextField bind:value={title} placeholder="Title" aria-label="Title" />
	<TextArea
		bind:value={text}
		placeholder="Paste or write the text, Markdown allowed"
		aria-label="Text"
	/>
	<div class="buttons">
		<Button
			type="submit"
			variant="primary"
			disabled={title.trim() === "" || text.trim() === ""}
			>Add</Button
		>
		<Button onclick={oncancel}>Cancel</Button>
	</div>
</form>

<style>
.paste {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3) var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
}
.buttons {
	display: flex;
	gap: var(--spacing-2);
}
</style>
