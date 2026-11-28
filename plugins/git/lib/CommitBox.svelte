<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import { Button, Icon } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The commit message and its button, at the panel's foot.
let { git }: { git: GitPanelController } = $props();
</script>

<div class="commit">
	<textarea
		aria-label="Commit message"
		placeholder="Commit message"
		rows="2"
		bind:value={() => git.message, (value) => (git.message = value)}
	></textarea>
	<Button variant="primary" disabled={!git.canCommit} onclick={git.commit}>
		<Icon icon={Check} class="size-3.5" />
		Commit
	</Button>
</div>

<style>
.commit {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}

/* Grows with the message, up to eight lines. */
textarea {
	field-sizing: content;
	min-height: calc(2lh + var(--spacing-3) + 2px);
	max-height: calc(8lh + var(--spacing-3) + 2px);
	padding: var(--spacing-1_5) var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text);
	font-size: var(--text-sm);
	line-height: var(--leading-tight);
	resize: none;
	outline-color: var(--color-focus);
}

textarea::placeholder {
	color: var(--color-text-muted);
}
</style>
