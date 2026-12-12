<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import {
	count,
	homePath,
	languageName,
	lastPart,
	stageName,
} from "../format.ts";

// Where a document came from, and what processing it went through.
let { content }: { content: DocumentContent } = $props();

const document = $derived(content.document);
</script>

<dl class="facts">
	{#if document.summary !== null}
		<dt>Summary</dt>
		<dd>{document.summary}</dd>
	{/if}
	{#if document.language !== null}
		<dt>Language</dt>
		<dd>{languageName(document.language)}</dd>
	{/if}
	<dt>File</dt>
	<dd
		class="mono"
		title={document.sourceUri === null
			? undefined
			: homePath(document.sourceUri)}
	>
		{document.sourceUri === null ? "pasted" : lastPart(document.sourceUri)}
	</dd>
	{#if document.author !== null}
		<dt>Author</dt>
		<dd>{document.author}</dd>
	{/if}
	{#if document.waitingOcr > 0}
		<dt>OCR</dt>
		<dd>
			{count(document.waitingOcr, "page waits", "pages wait")} for an OCR model
		</dd>
	{/if}
	<dt>Added</dt>
	<dd>
		{new Date(document.addedAt).toLocaleString("en-GB", {
			dateStyle: "medium",
			timeStyle: "short",
		})}
	</dd>
</dl>
<div class="history">
	<div class="label">History</div>
	{#each content.history as step, index (index)}
		<div class="step">
			<span class="stage">{stageName(step.stage)}</span
			><span class="ms">{Math.round(step.ms)} ms</span
			><span class="note">{step.note}</span>
		</div>
	{/each}
	{#if document.error !== null}
		<p class="error">{document.error}</p>
	{/if}
</div>

<style>
.facts {
	display: grid;
	grid-template-columns: auto 1fr;
	gap: var(--spacing-1) var(--spacing-3);
	margin: 0;
	font-size: var(--text-xs);
}
dt,
.label {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
dd {
	margin: 0;
	overflow: hidden;
	color: var(--color-text-soft);
	text-overflow: ellipsis;
}
.mono {
	font-family: var(--font-mono);
}
.history {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
}
.step {
	display: grid;
	grid-template-columns: 1fr auto;
	column-gap: var(--spacing-2);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.stage {
	color: var(--color-text);
}
.note {
	grid-row: 2;
	color: var(--color-text-muted);
}
.ms {
	color: var(--color-text-muted);
	font-variant-numeric: tabular-nums;
}
.error {
	margin: 0;
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
