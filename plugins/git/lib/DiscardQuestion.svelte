<script lang="ts">
import { Button } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The question before changes are thrown away.
let { git }: { git: GitPanelController } = $props();

const focus: Attachment<HTMLElement> = (node) => {
	node.querySelector("button")?.focus({ focusVisible: true });
};
</script>

{#if git.confirm}
	{@const { section, paths } = git.confirm}
	<div
		class="question"
		role="alertdialog"
		aria-label="Discard changes"
		{@attach focus}
	>
		<p title={paths.join("\n")}>
			Discard {section} changes to
			{paths.length === 1 ? paths[0] : `${paths.length} files`}?
		</p>
		<div class="answers">
			<Button onclick={git.discard}>Discard</Button>
			<Button variant="ghost" onclick={git.cancelDiscard}>Cancel</Button>
		</div>
	</div>
{/if}

<style>
.question {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
	font-size: var(--text-sm);
}

p {
	overflow-wrap: anywhere;
}

.answers {
	display: flex;
	gap: var(--spacing-2);
}
</style>
