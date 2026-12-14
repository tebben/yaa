<script lang="ts">
import {
	BookOpen,
	Calendar,
	ExternalLink,
	RotateCcw,
	Tag,
	User,
	X,
} from "@lucide/svelte";
import type { DocumentContent } from "@yaa/contracts/kb";
import { Button, IconButton, Kbd } from "@yaa/ui";
import { shortDate } from "../format.ts";
import Blocks from "./Blocks.svelte";
import DocumentHistory from "./DocumentHistory.svelte";
import DocumentOrigin from "./DocumentOrigin.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// The document picked in a space's list, beside it: a preview of its first
// page or its text, its details, or its history; to open it, open its
// original or process it again.
let { knowledge, content }: { knowledge: Knowledge; content: DocumentContent } =
	$props();

const TABS = ["Preview", "Details", "History"] as const;
// How many blocks the preview shows of a text.
const SHOWN = 40;
let tab = $state<(typeof TABS)[number]>("Preview");
const document = $derived(content.document);
const paged = $derived(document.kind === "pdf" || document.kind === "image");
let page = $state<string | undefined>(undefined);
$effect(() => {
	const id = document.id;
	page = undefined;
	if (!paged) return;
	knowledge.pageImage(id, 1).then(
		(url) => {
			if (document.id === id) page = url;
		},
		() => undefined,
	);
});
const link = $derived(
	document.sourceUri !== null && /^https?:\/\//.test(document.sourceUri)
		? document.sourceUri.replace(/^https?:\/\//, "")
		: undefined,
);
const status = $derived(
	document.details.find(([label]) => label === "State")?.[1],
);
</script>

<aside class="preview" aria-label={`Preview of ${document.title}`}>
	<div class="tabs" role="tablist" aria-label="Preview">
		{#each TABS as entry (entry)}
			<button
				type="button"
				role="tab"
				class="tab"
				aria-selected={tab === entry}
				onclick={() => {
					tab = entry;
				}}
			>
				{entry}
			</button>
		{/each}
		<span class="grow"></span>
		<IconButton
			icon={X}
			label="Close the preview"
			onclick={() => knowledge.focus(undefined)}
		/>
	</div>
	<div class="body">
		<h2>{document.title}</h2>
		<p class="meta">
			{#if status !== undefined}
				<span>{status}</span>
			{/if}
			{#if document.author !== null}
				<span><User size={12} /> {document.author}</span>
			{/if}
			{#if document.date !== null}
				<span
					><Calendar size={12} />
					{shortDate(document.date, Date.now())}</span
				>
			{/if}
			{#if document.tags.length > 0}
				<span
					><Tag size={12} />
					{document.tags.map((tag) => tag.name).join(", ")}</span
				>
			{/if}
		</p>
		{#if link !== undefined}
			<button
				type="button"
				class="link"
				onclick={() => void knowledge.openOriginal(document.id)}
			>
				<ExternalLink size={12} /> {link}
			</button>
		{/if}
		{#if tab === "Preview"}
			{#if document.summary !== null}
				<p class="summary">{document.summary}</p>
			{/if}
			{#if paged}
				{#if page !== undefined}
					<img class="page" src={page} alt={`Page 1 of ${document.title}`}>
				{:else}
					<p class="muted">Drawing the first page…</p>
				{/if}
			{:else}
				<div class="text">
					<Blocks
						blocks={content.blocks.slice(0, SHOWN)}
						empty="No text yet."
					/>
				</div>
			{/if}
		{:else if tab === "Details"}
			<DocumentOrigin {content} />
		{:else}
			<DocumentHistory {content} />
		{/if}
	</div>
	<footer>
		<Button onclick={() => knowledge.openDocument(document.id)}
			><BookOpen size={14} /> Open</Button
		>
		<Kbd keys={["Enter"]} />
		<Button onclick={() => void knowledge.openOriginal(document.id)}
			>Original</Button
		>
		<Kbd keys={["o"]} />
		<span class="grow"></span>
		<IconButton
			icon={RotateCcw}
			label="Process again"
			onclick={() => void knowledge.retryDocument(document.id)}
		/>
	</footer>
</aside>

<style>
.preview {
	display: flex;
	flex-direction: column;
	min-width: 0;
	height: 100%;
	min-height: 0;
	border-left: 1px solid var(--color-border);
	background: var(--color-surface);
}
.tabs {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	padding: 0 var(--spacing-2);
	border-bottom: 1px solid var(--color-border);
}
.tab {
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2);
	border-bottom: 2px solid transparent;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.tab[aria-selected="true"] {
	border-bottom-color: var(--color-accent);
	color: var(--color-text);
}
.grow {
	flex: 1;
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-2_5);
	min-height: 0;
	padding: var(--spacing-3) var(--spacing-4);
	overflow: hidden auto;
}
h2 {
	margin: 0;
	font-size: var(--text-lg);
	font-weight: var(--font-weight-medium);
}
.meta {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1) var(--spacing-3);
	margin: 0;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.meta span {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
}
.link {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	align-self: flex-start;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.link:hover {
	color: var(--color-text);
	text-decoration: underline;
}
.summary {
	margin: 0;
	color: var(--color-text);
	font-size: var(--text-sm);
}
.page {
	max-width: 100%;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
}
.text {
	font-size: var(--text-sm);
}
.muted {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
footer {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	padding: var(--spacing-2) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
</style>
