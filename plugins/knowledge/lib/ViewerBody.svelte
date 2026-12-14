<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import { codeLanguage, documentName } from "../table.ts";
import CodeView from "./CodeView.svelte";
import FallbackView from "./FallbackView.svelte";
import ImageView from "./ImageView.svelte";
import ItemView from "./ItemView.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import MarkdownView from "./MarkdownView.svelte";
import PdfView from "./PdfView.svelte";
import TextView from "./TextView.svelte";
import type { Viewer } from "./viewer.svelte.ts";

// The document itself, as its kind shows it and the View menu picks:
// a PDF's pages, an image, Markdown or code from the file, an issue or a
// message, or the text read from it.
let {
	knowledge,
	content,
	viewer,
	page,
	reading,
}: {
	knowledge: Knowledge;
	content: DocumentContent;
	viewer: Viewer;
	page: number | null;
	reading: boolean;
} = $props();

const document = $derived(content.document);
</script>

<div class="body" {@attach viewer.body}>
	{#if viewer.mode === "text"}
		<TextView blocks={content.blocks} empty="No text read yet" />
	{:else if document.kind === "pdf" && viewer.pdf !== undefined}
		<PdfView pdf={viewer.pdf} {page} />
	{:else if document.kind === "image"}
		<ImageView url={viewer.url} name={documentName(document)} />
	{:else if document.kind === "markdown" || document.kind === "text"}
		{#if viewer.problem !== undefined}
			<p class="problem">{viewer.problem}</p>
		{:else if viewer.text === undefined}
			<p class="muted">Reading…</p>
		{:else if document.kind === "markdown"}
			<MarkdownView
				text={viewer.text}
				source={viewer.mode === "source"}
				blocks={content.blocks}
				{reading}
			/>
		{:else}
			<CodeView
				text={viewer.text}
				language={codeLanguage(document.fileName) ?? "text"}
			/>
		{/if}
	{:else if document.kind === "issue" ||
		document.kind === "request" ||
		document.kind === "message"}
		<ItemView {content} />
	{:else if document.kind === "file"}
		<FallbackView
			{content}
			onopen={() => void knowledge.openOriginal(document.id)}
		/>
	{:else}
		<TextView blocks={content.blocks} empty="No text read yet" />
	{/if}
</div>

<style>
.body {
	position: relative;
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
}
.body :global(::highlight(kb-find)) {
	background: color-mix(in srgb, var(--color-state-attention) 30%, transparent);
}
.body :global(::highlight(kb-find-current)) {
	background: color-mix(in srgb, var(--color-state-attention) 70%, transparent);
}
.problem,
.muted {
	margin: var(--spacing-4);
	color: var(--color-text-muted);
}
.problem {
	color: var(--color-state-error);
}
</style>
