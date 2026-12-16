<script lang="ts">
import { Plus, RotateCcw, Sparkles } from "@lucide/svelte";
import type { DocumentContent } from "@yaa/contracts/kb";
import { Button, TextArea, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import { tagOriginName } from "../format.ts";
import { processingSteps } from "../table.ts";
import DetailsFile from "./DetailsFile.svelte";
import DetailsSteps from "./DetailsSteps.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import { leaveOnEnter } from "./leave-on-enter.svelte.ts";
import PropList from "./PropList.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// What the knowledge base knows of a document, to read and fix: its title
// and summary, each saved when left, its tags with where each came from,
// the properties its file gives, such as a note's front matter, the file,
// and each processing step with its model and time. Beside the
// document on a wide viewer, `side`, else in place of it.
let {
	knowledge,
	keys,
	content,
	side,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	content: DocumentContent;
	side: boolean;
} = $props();

const document = $derived(content.document);
let title = $state(untrack(() => content.document.title));
let summary = $state(untrack(() => content.document.summary ?? ""));
const writer = $derived(
	content.history.findLast((entry) => entry.stage === "enrich")?.model ?? null,
);
</script>

<div class={["details", { side }]}>
	<div class="column">
		<h3 class="first">Title</h3>
		<TextField
			bind:value={title}
			aria-label="Title"
			onkeydown={leaveOnEnter}
			onblur={() => {
				const next = title.trim();
				if (next !== "" && next !== document.title)
					void knowledge.updateDocument({ id: document.id, title: next });
			}}
		/>
		<h3>
			Summary
			<button
				type="button"
				class="link"
				onclick={() => void knowledge.regenerateSummary(document.id)}
			>
				<Sparkles size={12} />{writer === null
					? "Regenerate"
					: `${writer} · Regenerate`}
			</button>
		</h3>
		<TextArea
			bind:value={summary}
			aria-label="Summary"
			onblur={() => {
				const next = summary.trim();
				if (next !== "" && next !== document.summary)
					void knowledge.updateDocument({ id: document.id, summary: next });
			}}
		/>
		<h3>Tags</h3>
		<div class="tags">
			{#each document.tags as tag (tag.name)}
				<span class="tag"
					>{tag.name} <span class="origin">· {tagOriginName(tag.origin)}</span>
					<button
						type="button"
						aria-label={`Remove ${tag.name}`}
						onclick={() =>
							void knowledge.updateDocument({
								id: document.id,
								tags: document.tags
									.filter((one) => one.name !== tag.name)
									.map((one) => one.name),
							})}
					>
						×
					</button></span
				>
			{/each}
			<Button size="small" onclick={() => keys.pickDocumentTag(document)}
				><Plus size={12} />Tag</Button
			>
		</div>
		{#if document.properties.length > 0}
			<h3>Properties</h3>
			<PropList {side}>
				{#each document.properties as [key, value] (key)}
					<dt>{key}</dt>
					<dd>{value}</dd>
				{/each}
			</PropList>
		{/if}
		<h3>File</h3>
		<DetailsFile {knowledge} {document} {side} />
		<h3>
			Processing
			<button
				type="button"
				class="link"
				onclick={() => void knowledge.retryDocument(document.id)}
			>
				<RotateCcw size={12} />Process again
			</button>
		</h3>
		<DetailsSteps steps={processingSteps(content.history)} />
	</div>
</div>

<style>
.details {
	flex: 1;
	min-height: 0;
	overflow: auto;
	padding: var(--spacing-4_5) var(--spacing-4);
}
.side {
	flex: none;
	width: var(--spacing-doc-details);
	padding: var(--spacing-4) var(--spacing-4_5);
	border-left: 1px solid var(--color-border);
	background: var(--color-surface);
}
.column {
	display: flex;
	flex-direction: column;
	max-width: var(--spacing-reading);
	margin: 0 auto;
}
h3 {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	margin: 0;
	padding: var(--spacing-4_5) 0 var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.first {
	padding-top: 0;
}
.link {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	margin-left: auto;
	padding: 0;
	border: 0;
	background: transparent;
	color: var(--color-accent);
	font: inherit;
	font-size: var(--text-xs);
	font-weight: normal;
	letter-spacing: 0;
	text-transform: none;
	cursor: pointer;
}
.tags {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
}
.tag {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	padding: 0 var(--spacing-1_5) 0 var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: var(--color-raised);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}
.origin {
	color: var(--color-text-muted);
}
.tag button {
	padding: 0;
	border: 0;
	background: transparent;
	color: var(--color-text-muted);
	cursor: pointer;
}
</style>
