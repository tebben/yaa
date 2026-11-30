<script lang="ts">
import { Button } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import type { GitPanelController } from "./git-panel.svelte.ts";

// The question before something that cannot be undone.
let { git }: { git: GitPanelController } = $props();

const focus: Attachment<HTMLElement> = (node) => {
	node.querySelector("button")?.focus({ focusVisible: true });
};
</script>

{#if git.question}
	{@const { title, detail, action } = git.question}
	<div class="question" role="alertdialog" aria-label={action} {@attach focus}>
		<p>{title}</p>
		{#if detail}
			<p class="detail">{detail}</p>
		{/if}
		<div class="answers">
			<Button onclick={git.answer}>{action}</Button>
			<Button variant="ghost" onclick={git.cancelQuestion}>Cancel</Button>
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

.detail {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.answers {
	display: flex;
	gap: var(--spacing-2);
}
</style>
