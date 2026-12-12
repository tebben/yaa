<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import { byteSize } from "../format.ts";

// Where a document came from, and what processing it went through.
let { content }: { content: DocumentContent } = $props();

const document = $derived(content.document);
</script>

<dl class="facts">
	<dt>File</dt>
	<dd class="mono">{document.sourceUri?.split("/").at(-1) ?? "pasted"}</dd>
	<dt>Kind</dt>
	<dd>
		{document.kind}{document.pages === null ? "" : ` · ${document.pages} pages`}
		· {byteSize(document.bytes)}
	</dd>
	{#if document.author !== null}
		<dt>Author</dt>
		<dd>{document.author}</dd>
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
			<span class="stage">{step.stage}</span
			><span class="note">{step.note}</span
			><span class="ms">{Math.round(step.ms)} ms</span>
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
	gap: var(--spacing-1);
}
.step {
	display: grid;
	grid-template-columns: var(--spacing-short-field) 1fr auto;
	gap: var(--spacing-2);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.stage {
	color: var(--color-text);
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
