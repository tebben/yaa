<script lang="ts">
import type { PdfView } from "./pdf-view.svelte.ts";

// The page being read, "7 of 24": typing a number and Enter goes there.
let { pdf }: { pdf: PdfView } = $props();
let typed = $state<string | undefined>(undefined);
</script>

<label class="box">
	<input
		type="text"
		inputmode="numeric"
		aria-label="Page"
		value={typed ?? String(pdf.page)}
		oninput={(event) => {
			typed = event.currentTarget.value;
		}}
		onblur={() => {
			typed = undefined;
		}}
		onkeydown={(event) => {
			if (event.key !== "Enter") return;
			const page = Number(typed);
			if (Number.isInteger(page)) pdf.goTo(page);
			typed = undefined;
			event.currentTarget.blur();
		}}
	>
	of {pdf.pages}
</label>

<style>
.box {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
input {
	width: calc(var(--spacing-4) * 2.2);
	height: var(--spacing-row);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text);
	font: inherit;
	text-align: center;
}
</style>
