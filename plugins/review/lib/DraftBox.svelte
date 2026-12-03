<script lang="ts">
import type { Annotation } from "@yaa/contracts/annotations";
import { Button, Markdown } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// An agent-drafted reply or fix on a reviewer's thread, awaiting user approval.
let {
	panel,
	annotation,
}: { panel: ReviewPanelController; annotation: Annotation } = $props();
const draft = $derived(annotation.draft);
</script>

{#if draft}
	<div class="draft">
		<p class="label">
			{draft.kind === "reply" ? "Drafted reply" : "Suggested fix"}
		</p>
		<div class="body"><Markdown text={draft.text} /></div>
		<div class="actions">
			<Button
				variant="primary"
				disabled={panel.busy}
				onclick={() => panel.approveDraft(annotation)}
			>
				{draft.kind === "reply" ? "Approve & post" : "Approve & fix"}
			</Button>
			{#if draft.kind === "reply"}
				<Button
					disabled={panel.busy}
					onclick={() => panel.editDraft(annotation)}
				>
					Edit
				</Button>
			{/if}
			<Button
				variant="ghost"
				disabled={panel.busy}
				onclick={() => panel.discardDraft(annotation)}
			>
				Discard
			</Button>
		</div>
	</div>
{/if}

<style>
.draft {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	padding: var(--spacing-2);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-raised);
}

.label {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.body {
	color: var(--color-text);
	font-size: var(--text-sm);
}

.actions {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	gap: var(--spacing-1_5);
}
</style>
