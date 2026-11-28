<script lang="ts">
import { Button } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The commit message and its button.
let { git }: { git: GitPanelController } = $props();
</script>

<label>
	Commit message
	<textarea
		bind:value={() => git.message, (value) => (git.message = value)}
	></textarea>
</label>
<Button disabled={!git.canCommit} onclick={git.commit}>Commit</Button>

<style>
label {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}

textarea {
	border: 1px solid var(--color-border-strong);
	background: var(--color-raised);
	color: var(--color-text);
}
</style>
