<script lang="ts">
import { Button, TextField } from "@yaa/ui";
import type { Ticket } from "./ticket.svelte.ts";

// The ticket's title to change. Its description is Jira's own document
// format, which stays read-only (docs/spec/04-connectors.md).
let { ticket }: { ticket: Ticket } = $props();
</script>

<form
	class="editor"
	onsubmit={(event) => {
		event.preventDefault();
		ticket.saveTitle();
	}}
>
	<TextField
		placeholder="Title"
		aria-label="Title"
		bind:value={() => ticket.title, (text) => (ticket.title = text ?? "")}
	/>
	<div class="buttons">
		<Button variant="ghost" onclick={ticket.cancelEdit}>Cancel</Button>
		<Button
			type="submit"
			variant="primary"
			disabled={ticket.busy || ticket.title.trim() === ""}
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
