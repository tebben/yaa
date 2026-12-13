<script lang="ts">
import { ArrowLeft, Columns2, RotateCcw, Trash } from "@lucide/svelte";
import { IconButton, Segmented } from "@yaa/ui";
import { untrack } from "svelte";
import { documentDescription } from "../format.ts";
import Blocks from "./Blocks.svelte";
import ChunkList from "./ChunkList.svelte";
import DocumentDetails from "./DocumentDetails.svelte";
import DocumentHistory from "./DocumentHistory.svelte";
import { createDocumentView } from "./document-view.svelte.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import OriginalPage from "./OriginalPage.svelte";
import Page from "./Page.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A document opened from a search or a space: its text as extracted, its
// passages or its history, beside its details or its original page.
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

const content = $derived(knowledge.open);
const view = createDocumentView(untrack(() => knowledge));
let scroller = $state<HTMLElement>();
$effect(() => {
	if (content !== undefined) void view.load(content.document);
});
</script>

<Page
	title={content?.document.title ?? "Document"}
	description={content === undefined
		? ""
		: documentDescription(content.document, knowledge.spaceName)}
	wide
	bind:scroller
>
	{#snippet actions()}
		<IconButton
			icon={ArrowLeft}
			label="Back"
			shortcut={keys.keys("knowledge.back")}
			onclick={() => knowledge.back()}
		/>
		{#if content !== undefined}
			{#if content.document.kind === "pdf" || content.document.kind === "image"}
				<IconButton
					icon={Columns2}
					label="Show the original beside the text"
					pressed={view.original}
					onclick={() => view.toggleOriginal(content.document)}
				/>
			{/if}
			{#if content.document.status === "failed"}
				<IconButton
					icon={RotateCcw}
					label="Run again"
					onclick={() => void knowledge.retryDocument(content.document.id)}
				/>
			{/if}
			<IconButton
				icon={Trash}
				label="Delete the document"
				shortcut={keys.keys("knowledge.delete")}
				onclick={() => void knowledge.deleteDocument(content.document.id)}
			/>
		{/if}
	{/snippet}
	{#if content !== undefined}
		<div class="document" class:split={view.original}>
			<div class="main">
				<Segmented
					value={view.tab}
					options={[
						{ value: "text", label: "Text" },
						{ value: "passages", label: "Passages" },
						{ value: "history", label: "History" },
					]}
					label="What to show of the document"
					onchange={(tab) => void view.showTab(content.document, tab)}
				/>
				{#if view.tab === "text"}
					<article
						class="reader"
						{@attach scroller && view.follow(scroller, () => content.document)}
					>
						<Blocks
							blocks={content.blocks}
							empty={content.document.waitingOcr > 0
								? "No text yet: it is read once this space has something to read scans, under Models."
								: "No text yet."}
						/>
					</article>
				{:else if view.tab === "passages"}
					<ChunkList chunks={view.chunks} />
				{:else}
					<DocumentHistory {content} />
				{/if}
			</div>
			{#if view.original}
				<OriginalPage {view} document={content.document} />
			{:else}
				{#key content.document.id}
					<DocumentDetails {knowledge} {content} />
				{/key}
			{/if}
		</div>
	{/if}
</Page>

<style>
.document {
	display: grid;
	grid-template-columns: minmax(0, 1fr) var(--spacing-field);
	align-items: start;
	gap: var(--spacing-4);
}
.document.split {
	grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.main {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	min-width: 0;
}
.reader {
	min-width: 0;
	padding: var(--spacing-1) var(--spacing-1) var(--spacing-4);
}
</style>
