<script lang="ts">
import type { Block } from "@yaa/contracts/kb";
import Blocks from "./Blocks.svelte";

// The text the knowledge base read from a document, block by block, at a
// readable width: a PDF's or a scan's text, a web page, a plugin's file.
let { blocks, empty }: { blocks: readonly Block[]; empty: string } = $props();
</script>

<div class="scroll">
	<div class="prose">
		<Blocks {blocks} {empty} />
	</div>
</div>

<style>
.scroll {
	flex: 1;
	min-height: 0;
	overflow: auto;
}
.prose {
	max-width: var(--spacing-reading);
	margin: 0 auto;
	padding: var(--spacing-4_5) var(--spacing-4) var(--spacing-4);
	font-size: var(--text-base);
	line-height: var(--leading-prose);
}
</style>
