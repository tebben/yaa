<script lang="ts">
import type { KbDocument } from "@yaa/contracts/kb";
import {
	byteSize,
	count,
	homePath,
	languageName,
	sourceHow,
	sourceLabel,
} from "../format.ts";
import { dayLong, kindLabel, momentText } from "../table.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import PropList from "./PropList.svelte";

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
// A drive is named as it is; "Folder" reads as a word of the line.
const reads = $derived.by(() => {
	if (source === undefined) return "";
	const text = sourceHow(source, knowledge.drives);
	return source.kind === "files" ? text : text.toLowerCase();
});
// Where the file is: where its source moved it, else where it was read; a
// drive's file is named by its id until then.
const location = $derived(
	document.settled?.to != null && document.fileName !== null
		? `${document.settled.to}/${document.fileName}`
		: source?.kind === "files"
			? null
			: document.sourceUri,
);
// A file on this computer, still where it was read.
const file = $derived(
	location === document.sourceUri &&
		document.sourceUri !== null &&
		!/^https?:/.test(document.sourceUri) &&
		document.fileName !== null,
);
</script>

<PropList {side}>
	<dt>Kind</dt>
	<dd>{kind}</dd>
	{#if location !== null && !side}
		<dt>Location</dt>
		<dd>
			<span class="mono">{homePath(location)}</span>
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
		{source === undefined ? "Uploads" : `${sourceLabel(source)} · ${reads}`}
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
	{#if document.settled !== null}
		<dt>After ingest</dt>
		<dd>
			{document.settled.to === null
				? "Moved to the trash"
				: `Moved to ${homePath(document.settled.to)}`}
			· {momentText(document.settled.at)}
		</dd>
	{/if}
</PropList>

<style>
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
