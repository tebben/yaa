<script lang="ts">
import type { PdfView } from "./pdf-view.svelte.ts";

// A PDF's pages, one under the other at the view's width; each draws as it
// comes near, with its text to select and find in.
let { pdf, page }: { pdf: PdfView; page: number | null } = $props();

// A passage picked in the results goes to its page.
$effect(() => {
	if (page !== null && pdf.pages > 0) pdf.goTo(page);
});
</script>

<div class="canvas" {@attach pdf.view}>
	{#if pdf.problem !== undefined}
		<p class="problem">{pdf.problem}</p>
	{/if}
	{#each pdf.numbers as at (at)}
		{@const box = pdf.box(at)}
		<div
			class="page"
			style:width={`${box.width}px`}
			style:height={`${box.height}px`}
			data-page={at}
			{@attach pdf.pageOf(at)}
		>
			<canvas></canvas>
			<div class="textLayer"></div>
		</div>
	{/each}
</div>

<style>
.canvas {
	display: flex;
	flex: 1;
	flex-direction: column;
	align-items: center;
	gap: var(--spacing-3_5);
	min-height: 0;
	padding: var(--spacing-4_5) 0;
	overflow: auto;
	background: var(--color-chrome);
}
.problem {
	color: var(--color-state-error);
}
.page {
	position: relative;
	flex: none;
	background: var(--color-raised);
	box-shadow: var(--shadow-overlay);
}
canvas {
	display: block;
	width: 100%;
	height: 100%;
}
/* pdf.js's text layer: its spans sit over the drawn text, unseen but
   selectable, sized from --total-scale-factor. */
.page :global(.textLayer) {
	position: absolute;
	inset: 0;
	overflow: clip;
	line-height: 1;
	text-align: initial;
	transform-origin: 0 0;
	--min-font-size: 1;
	--text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
	--min-font-size-inv: calc(1 / var(--min-font-size));
}
.page :global(.textLayer :is(span, br)) {
	position: absolute;
	color: transparent;
	white-space: pre;
	cursor: text;
	transform-origin: 0% 0%;
}
.page :global(.textLayer > :not(.markedContent)),
.page :global(.textLayer .markedContent span:not(.markedContent)) {
	--font-height: 0;
	--scale-x: 1;
	--rotate: 0deg;
	font-size: calc(var(--text-scale-factor) * var(--font-height));
	transform: rotate(var(--rotate)) scaleX(var(--scale-x))
		scale(var(--min-font-size-inv));
}
.page :global(.textLayer .markedContent) {
	display: contents;
}
.page :global(.textLayer ::selection) {
	background: color-mix(in srgb, var(--color-accent) 40%, transparent);
	color: transparent;
}
.page :global(.textLayer br::selection) {
	background: transparent;
}
.page :global(.textLayer .endOfContent) {
	position: absolute;
	inset: 100% 0 0;
	display: block;
	user-select: none;
}
</style>
