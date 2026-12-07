<script lang="ts">
import { Button, TextArea, TextField } from "@yaa/ui";
import type { Issue } from "./issue.svelte.ts";

// The title and the description, which are markdown, to change.
let { issue }: { issue: Issue } = $props();
</script>

<form
	class="editor"
	onsubmit={(event) => {
		event.preventDefault();
		issue.save();
	}}
>
	<TextField
		placeholder="Title"
		aria-label="Title"
		bind:value={() => issue.title, (text) => (issue.title = text ?? "")}
	/>
	<TextArea
		placeholder="Description, in markdown"
		aria-label="Description"
		bind:value={
			() => issue.description,
			(text) => (issue.description = text ?? "")
		}
	/>
	<div class="buttons">
		<Button variant="ghost" onclick={issue.cancelEdit}>Cancel</Button>
		<Button
			type="submit"
			variant="primary"
			disabled={issue.busy || issue.title.trim() === ""}
			>Save</Button
		>
	</div>
</form>

<style>
.editor {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}
.buttons {
	display: flex;
	justify-content: flex-end;
	gap: var(--spacing-2);
}
</style>
