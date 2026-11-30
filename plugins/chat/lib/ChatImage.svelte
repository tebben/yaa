<script lang="ts">
import type { Snippet } from "svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// An image of the worktree an agent's markdown shows, which opens in the
// editor. `fallback` shows while there is no image: before it is read, and for
// a file that cannot be.
let {
	path,
	alt,
	view,
	fallback,
}: {
	path: string;
	alt: string;
	view: TranscriptView;
	fallback?: Snippet;
} = $props();

$effect(() => view.images.show(path));
const image = $derived(view.images.get(path));
</script>

{#if image && "url" in image}
	<button
		type="button"
		title={path}
		aria-label={`Open ${alt}`}
		onclick={() => view.openFile(path)}
	>
		<img src={image.url} {alt}>
	</button>
{:else}
	{@render fallback?.()}
{/if}

<style>
/* The column's width, not the image's: an SVG with no size of its own takes
   the width it is given, and would have none in a box that fits it. */
button {
	display: block;
	width: 100%;
	cursor: pointer;
	outline-color: var(--color-focus);
}

img {
	display: block;
	max-width: 100%;
	max-height: calc(var(--spacing-row) * 12);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-panel);
	background: var(--color-chrome);
}

button:hover img {
	border-color: var(--color-accent);
}
</style>
