<script lang="ts">
import { Button, TextArea } from "@yaa/ui";
import type { createIssuePanel } from "./issue-panel.svelte.ts";

// Where a comment is written; Ctrl Enter posts it.
let { issues }: { issues: ReturnType<typeof createIssuePanel> } = $props();
</script>

<form
	class="comment"
	onsubmit={(event) => {
		event.preventDefault();
		issues.postComment();
	}}
>
	<TextArea
		placeholder="Comment"
		aria-label="Comment"
		bind:value={() => issues.comment, (text) => (issues.comment = text ?? "")}
	/>
	<div class="foot">
		<Button
			type="submit"
			variant="primary"
			title="Ctrl Enter"
			disabled={issues.busy || issues.comment.trim() === ""}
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
