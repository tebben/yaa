<script lang="ts">
import { ArrowLeft, RotateCcw, Trash } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { byteSize, count } from "../format.ts";
import Blocks from "./Blocks.svelte";
import DocumentDetails from "./DocumentDetails.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import Page from "./Page.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A document opened from a search or a space: its text as extracted, and its
// details beside it.
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

const content = $derived(knowledge.open);
const description = $derived(
	content === undefined
		? ""
		: [
				knowledge.spaceName(content.document.space),
				content.document.kind.toUpperCase(),
				content.document.pages === null
					? ""
					: count(content.document.pages, "page", "pages"),
				byteSize(content.document.bytes),
			]
				.filter((part) => part !== "")
				.join(" · "),
);
</script>

<Page title={content?.document.title ?? "Document"} {description} wide>
	{#snippet actions()}
		<IconButton
			icon={ArrowLeft}
			label="Back"
			shortcut={keys.keys("knowledge.back")}
			onclick={() => knowledge.back()}
		/>
		{#if content !== undefined}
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
		<div class="document">
			<article class="reader">
				<Blocks
					blocks={content.blocks}
					empty={content.document.waitingOcr > 0
						? "No text yet: an OCR model reads it once you download one from Search."
						: "No text yet."}
				/>
			</article>
			{#key content.document.id}
				<DocumentDetails {knowledge} {content} />
			{/key}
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
.reader {
	min-width: 0;
	padding: var(--spacing-1) var(--spacing-1) var(--spacing-4);
}
</style>
