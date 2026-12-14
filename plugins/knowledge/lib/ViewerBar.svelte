<script lang="ts">
import {
	Copy,
	Ellipsis,
	ExternalLink,
	Maximize2,
	Minimize2,
	TextSearch,
	X,
} from "@lucide/svelte";
import type { DocumentContent } from "@yaa/contracts/kb";
import { IconButton, Menu, Segmented } from "@yaa/ui";
import { documentName } from "../table.ts";
import { kindIcon } from "./kind-icon.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import PageBox from "./PageBox.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";
import type { Viewer } from "./viewer.svelte.ts";

// The viewer's bar: the document's kind and name, Document or Details, what
// its kind adds (a PDF's page and the View menu, a code file's Copy, an
// issue's link to its page), then find, reading mode, more and close.
let {
	knowledge,
	keys,
	content,
	viewer,
	details,
	both,
	reading,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	content: DocumentContent;
	viewer: Viewer;
	details: boolean;
	// Whether Details shows beside the document, on a wide viewer.
	both: boolean;
	reading: boolean;
} = $props();

const document = $derived(content.document);
const icon = $derived(kindIcon(document));
const item = $derived(
	document.kind === "issue" ||
		document.kind === "request" ||
		document.kind === "html",
);
let viewOpen = $state(false);
let moreOpen = $state(false);
const MORE = [
	{ value: "original", label: "Open original" },
	{ value: "reveal", label: "Show in folder" },
	{ value: "tag", label: "Tag…" },
	{ value: "move", label: "Move to space…" },
	{ value: "retry", label: "Process again" },
	{ value: "delete", label: "Delete" },
];
const more = (value: string) => {
	if (value === "original") void knowledge.openOriginal(document.id);
	else if (value === "reveal") void knowledge.revealOriginal(document.id);
	else if (value === "tag") keys.pickDocumentTag(document);
	else if (value === "move") keys.moveDocument(document);
	else if (value === "retry") void knowledge.retryDocument(document.id);
	else if (value === "delete") void knowledge.deleteDocument(document.id);
};
</script>

<div class="bar">
	<span class="kind" style:color={icon.tone}><icon.icon size={16} /></span>
	<span class="name" title={documentName(document)}
		>{documentName(document)}</span
	>
	{#if both}
		<span class="both"><span>Document</span><span>Details</span></span>
	{:else}
		<Segmented
			label="Document or its details"
			value={details ? "details" : "document"}
			options={[
				{ value: "document", label: "Document" },
				{ value: "details", label: "Details" },
			]}
			onchange={(value) => knowledge.setDetails(value === "details")}
		/>
	{/if}
	<span class="grow"></span>
	{#if !details || both}
		{#if viewer.pdf !== undefined && viewer.mode === "original"}
			<PageBox pdf={viewer.pdf} />
		{/if}
		{#if viewer.modes.length > 0}
			<Menu
				look="button"
				text={document.kind === "pdf"
					? "View"
					: `View: ${viewer.modes.find((one) => one.value === viewer.mode)?.label}`}
				label="View"
				items={viewer.modes}
				value={viewer.mode}
				open={viewOpen}
				onopenchange={(next) => {
					viewOpen = next;
				}}
				onselect={(value) => {
					const picked = viewer.modes.find((one) => one.value === value);
					if (picked !== undefined) viewer.mode = picked.value;
				}}
				side="bottom"
				align="end"
			/>
		{/if}
		{#if document.kind === "text" && viewer.text !== undefined}
			{@const text = viewer.text}
			<IconButton
				icon={Copy}
				label="Copy"
				onclick={() => void navigator.clipboard.writeText(text)}
			/>
		{/if}
		{#if item}
			<IconButton
				icon={ExternalLink}
				label="Open its page"
				onclick={() => void knowledge.openOriginal(document.id)}
			/>
		{/if}
		<span class="separator"></span>
	{/if}
	<IconButton
		icon={TextSearch}
		label="Find"
		shortcut={keys.keys("knowledge.find")}
		onclick={() => {
			if (details && !both) knowledge.setDetails(false);
			keys.finding = true;
		}}
	/>
	<IconButton
		icon={reading ? Minimize2 : Maximize2}
		label={reading ? "Leave reading mode" : "Reading mode"}
		shortcut={keys.keys("knowledge.reading")}
		onclick={() => knowledge.setReading(!reading)}
	/>
	<Menu
		icon={Ellipsis}
		label="More"
		items={MORE}
		value=""
		open={moreOpen}
		onopenchange={(next) => {
			moreOpen = next;
		}}
		onselect={more}
		side="bottom"
		align="end"
	/>
	<IconButton
		icon={X}
		label="Close"
		onclick={() =>
			reading ? knowledge.setReading(false) : knowledge.closeDocument()}
	/>
</div>

<style>
.bar {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	height: calc(var(--spacing-header) + var(--spacing-1));
	padding: 0 var(--spacing-1_5) 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
	white-space: nowrap;
}
.bar > :global(*:not(.name)) {
	flex-shrink: 0;
}
.kind {
	display: flex;
}
.name {
	min-width: 0;
	overflow: hidden;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
}
.both {
	display: inline-flex;
	gap: var(--spacing-0_5);
	padding: var(--spacing-0_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.both span {
	padding: 0 var(--spacing-2);
	border-radius: var(--radius-chip);
	background: var(--color-selection);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	line-height: var(--leading-tight);
}
.grow {
	flex: 1;
}
.separator {
	flex: none;
	width: 1px;
	height: var(--spacing-4_5);
	margin: 0 var(--spacing-0_5);
	background: var(--color-border);
}
</style>
