<script lang="ts">
import { ArrowLeft, RotateCcw, Trash } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import Blocks from "./Blocks.svelte";
import DocumentDetails from "./DocumentDetails.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";
import ViewHead from "./ViewHead.svelte";

// A document opened from a search or a space: its text as extracted, and its
// details beside it.
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

const content = $derived(knowledge.open);
</script>

<ViewHead
	title={content?.document.title ?? "Document"}
	detail={content === undefined
		? ""
		: knowledge.spaceName(content.document.space)}
>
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
</ViewHead>
{#if content !== undefined}
	<div class="document">
		<article class="reader"><Blocks blocks={content.blocks} /></article>
		{#key content.document.id}
			<DocumentDetails {knowledge} {content} />
		{/key}
	</div>
{/if}

<style>
.document {
	display: grid;
	flex: 1;
	grid-template-columns: 1fr var(--spacing-menu);
	min-height: 0;
}
.reader {
	min-height: 0;
	padding: var(--spacing-4) var(--spacing-4) var(--spacing-4) var(--spacing-4_5);
	overflow-y: auto;
}
.reader > :global(*) {
	max-width: var(--spacing-reading);
	margin: 0 auto;
}
</style>
