<script lang="ts">
import { Button, TextArea } from "@yaa/ui";
import type { EditorAnnotations } from "./annotations.svelte.ts";

// The box under the code that an annotation is written in.
let { annotations }: { annotations: EditorAnnotations } = $props();

const lines = $derived.by(() => {
	const { writing } = annotations;
	if (writing === undefined) return "";
	const { startLine, endLine, source, path } = writing.anchor;
	const range =
		startLine === endLine ? `${startLine}` : `${startLine}-${endLine}`;
	return `${path}:${range} (${source === "worktree" ? "new" : "old"})`;
});
</script>

{#if annotations.writing}
	<form
		class="composer"
		aria-label={annotations.writing.ask ? "New question" : "New annotation"}
		onsubmit={(event) => {
			event.preventDefault();
			annotations.save();
		}}
	>
		<p class="place">{lines}</p>
		<TextArea
			aria-label={annotations.writing.ask ? "Question" : "Comment"}
			placeholder={annotations.writing.ask
				? "Ask the agent about these lines"
				: "Comment for the agent"}
			bind:value={annotations.text}
			{@attach annotations.field}
		/>
		<div class="actions">
			<Button onclick={annotations.cancel}>Cancel</Button>
			<Button
				type="submit"
				variant="primary"
				disabled={annotations.saving || annotations.text.trim() === ""}
			>
				{annotations.writing.ask ? "Ask" : "Annotate"}
			</Button>
		</div>
	</form>
{/if}

<style>
.composer {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	padding: var(--spacing-2) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}

.place {
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.actions {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: var(--spacing-1_5);
}
</style>
