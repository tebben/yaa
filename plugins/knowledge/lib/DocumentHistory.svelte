<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import { stageName } from "../format.ts";

// What processing a document went through, oldest first, and why it failed
// if it did.
let { content }: { content: DocumentContent } = $props();
</script>

<ol class="history">
	{#each content.history as step, index (index)}
		<li class="step">
			<span class="stage">{stageName(step.stage)}</span>
			<span class="note">{step.note}</span>
			<span class="at"
				>{new Date(step.at).toLocaleTimeString("en-GB", {
					hour: "2-digit",
					minute: "2-digit",
				})}
				· {Math.round(step.ms)} ms</span
			>
		</li>
	{/each}
</ol>
{#if content.document.error !== null}
	<p class="error">{content.document.error}</p>
{/if}

<style>
.history {
	margin: 0;
	padding: 0;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	list-style: none;
}
.step {
	display: grid;
	grid-template-columns: var(--spacing-short-field) minmax(0, 1fr) auto;
	align-items: baseline;
	gap: var(--spacing-3);
	padding: var(--spacing-2) var(--spacing-3_5);
	font-size: var(--text-sm);
}
.step + .step {
	border-top: 1px solid var(--color-border);
}
.stage {
	color: var(--color-text);
}
.note {
	color: var(--color-text-soft);
}
.at {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.error {
	margin: var(--spacing-2) 0 0;
	color: var(--color-state-error);
	font-size: var(--text-sm);
}
</style>
