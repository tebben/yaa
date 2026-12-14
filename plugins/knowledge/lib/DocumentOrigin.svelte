<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import {
	count,
	homePath,
	languageName,
	originName,
	tagOriginName,
} from "../format.ts";

// What enrichment found about a document, and where it came from.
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
	{#each document.details as [label, value] (label)}
		<dt>{label}</dt>
		<dd>{value}</dd>
	{/each}
	{#if document.tags.length > 0}
		<dt>Tags from</dt>
		<dd>
			{document.tags
				.map((tag) => `${tag.name} (${tagOriginName(tag.origin)})`)
				.join(", ")}
		</dd>
	{/if}
	<dt>From</dt>
	<dd
		class="mono"
		title={document.sourceUri === null
			? undefined
			: homePath(document.sourceUri)}
	>
		{originName(document)}
	</dd>
	{#if document.author !== null}
		<dt>Author</dt>
		<dd>{document.author}</dd>
	{/if}
	{#if document.suggestedTags.length > 0}
		<dt>Suggested</dt>
		<dd>{document.suggestedTags.map((tag) => `#${tag}`).join(" ")}</dd>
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
<style>
.facts {
	display: grid;
	grid-template-columns: auto 1fr;
	gap: var(--spacing-1) var(--spacing-3);
	margin: 0;
	font-size: var(--text-xs);
}
dt {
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
</style>
