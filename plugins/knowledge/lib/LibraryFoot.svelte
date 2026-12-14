<script lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/svelte";
import type { KbSource } from "@yaa/contracts/kb";
import { Button, IconButton, Kbd } from "@yaa/ui";
import { rangeText } from "../table.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// The table's foot: which rows the page shows and arrows to the next and
// the previous page, then the keys; or, while a delete waits, Undo.
let {
	knowledge,
	keys,
	paged,
	source,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	paged: boolean;
	source: KbSource | undefined;
} = $props();

const library = $derived(knowledge.library);
const narrowed = $derived(
	source !== undefined && library.total !== source.documents,
);
</script>

<div class="foot">
	{#if library.pendingDelete !== undefined}
		<span class="deleted"
			>{library.pendingDelete.toLocaleString("en")} deleted</span
		>
		<Button variant="ghost" onclick={library.undoDelete}>Undo</Button>
	{:else if paged}
		<span class="range">
			{rangeText(
				library.page,
				library.documents.length,
				library.total,
			)}{narrowed ? ` · ${source?.documents} in source` : ""}
		</span>
		<IconButton
			icon={ChevronLeft}
			label="Previous page"
			size="row"
			disabled={library.page === 0}
			onclick={() => library.turn(-1)}
		/>
		<IconButton
			icon={ChevronRight}
			label="Next page"
			size="row"
			disabled={library.page >= library.pages - 1}
			onclick={() => library.turn(1)}
		/>
	{/if}
	<span class="grow"></span>
	<span class="key"><Kbd keys={["↑", "↓"]} /> show</span>
	<span class="key"><Kbd keys={["Enter"]} /> open</span>
	<span class="key"><Kbd keys={keys.keys("knowledge.tick")} /> select</span>
	<span class="key"><Kbd keys={keys.keys("knowledge.upload")} /> upload</span>
</div>

<style>
.foot {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-pager);
	padding: 0 var(--spacing-3);
	overflow: hidden;
	border-top: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.range {
	margin-right: var(--spacing-2);
	font-variant-numeric: tabular-nums;
}
.deleted {
	color: var(--color-text-soft);
}
.grow {
	flex: 1;
}
.key {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	margin-left: var(--spacing-2_5);
}
</style>
