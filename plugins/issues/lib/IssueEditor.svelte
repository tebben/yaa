<script lang="ts">
import { Button, TextArea, TextField } from "@yaa/ui";
import type { createIssuePanel } from "./issue-panel.svelte.ts";

// The title and the description, which are markdown, to change.
let { issues }: { issues: ReturnType<typeof createIssuePanel> } = $props();
</script>

<form
	class="editor"
	onsubmit={(event) => {
		event.preventDefault();
		issues.save();
	}}
>
	<TextField
		placeholder="Title"
		aria-label="Title"
		bind:value={() => issues.title, (text) => (issues.title = text ?? "")}
	/>
	<TextArea
		placeholder="Description, in markdown"
		aria-label="Description"
		bind:value={
			() => issues.description,
			(text) => (issues.description = text ?? "")
		}
	/>
	<div class="buttons">
		<Button variant="ghost" onclick={issues.cancelEdit}>Cancel</Button>
		<Button
			type="submit"
			variant="primary"
			disabled={issues.busy || issues.title.trim() === ""}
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
