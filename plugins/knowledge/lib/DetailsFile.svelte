<script lang="ts">
import type { KbDocument } from "@yaa/contracts/kb";
import {
	byteSize,
	count,
	homePath,
	languageName,
	sourceLabel,
	sourceReads,
} from "../format.ts";
import { dayLong, kindLabel, momentText } from "../table.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A document's file: its kind and size, where it is, the source that keeps
// it, its date, its language and when it was added.
let {
	knowledge,
	document,
	side,
}: { knowledge: Knowledge; document: KbDocument; side: boolean } = $props();

const source = $derived(
	document.source === null ? undefined : knowledge.sourceOf(document.source),
);
const kind = $derived(
	[
		kindLabel(document),
		document.pages === null ? "" : count(document.pages, "page", "pages"),
		byteSize(document.bytes),
	]
		.filter((part) => part !== "")
		.join(" · "),
);
const file = $derived(
	document.sourceUri !== null &&
		!/^https?:/.test(document.sourceUri) &&
		document.fileName !== null,
);
</script>

<dl class={["props", { side }]}>
	<dt>Kind</dt>
	<dd>{kind}</dd>
	{#if document.sourceUri !== null && !side}
		<dt>Location</dt>
		<dd>
			<span class="mono">{homePath(document.sourceUri)}</span>
			{#if file}
				<button
					type="button"
					class="link"
					onclick={() => void knowledge.revealOriginal(document.id)}
				>
					Show in folder
				</button>
			{/if}
		</dd>
	{/if}
	<dt>Source</dt>
	<dd>
		{source === undefined
			? "Uploads"
			: `${sourceLabel(source)} · ${sourceReads(source).toLowerCase()}`}
	</dd>
	{#if document.date !== null}
		<dt>{side ? "Date" : "Document date"}</dt>
		<dd>{dayLong(document.date)}</dd>
	{/if}
	{#if document.language !== null}
		<dt>Language</dt>
		<dd>{languageName(document.language)}</dd>
	{/if}
	{#each document.details as [label, value] (label)}
		<dt>{label}</dt>
		<dd>{value}</dd>
	{/each}
	<dt>Added</dt>
	<dd>{momentText(document.addedAt)}</dd>
</dl>

<style>
.props {
	display: grid;
	grid-template-columns: var(--spacing-form-label) 1fr;
	margin: 0;
	overflow: hidden;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
	font-size: var(--text-sm);
}
.side {
	grid-template-columns: calc(var(--spacing-form-label) - var(--spacing-4)) 1fr;
}
dt,
dd {
	margin: 0;
	padding: var(--spacing-1_5) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
dt:first-of-type,
dt:first-of-type + dd {
	border-top: 0;
}
dt {
	color: var(--color-text-muted);
}
dd {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
	color: var(--color-text);
	overflow-wrap: anywhere;
}
.mono {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.link {
	padding: 0;
	border: 0;
	background: transparent;
	color: var(--color-accent);
	font: inherit;
	cursor: pointer;
}
</style>
