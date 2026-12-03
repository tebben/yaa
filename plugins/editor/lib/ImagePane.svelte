<script lang="ts">
import type { EditorPanelController } from "./editor-panel.svelte.ts";

// The image the file on screen is or draws, fitted into the panel.
let { editor }: { editor: EditorPanelController } = $props();
</script>

{#if editor.read.current === "image" && editor.active?.path !== undefined}
	{@const path = editor.active.path}
	{@const image = editor.read.image}
	{#key path}
		<div class="image" tabindex="-1" {@attach editor.read.attach}>
			{#if image && "url" in image}
				<img src={image.url} alt={path}>
			{:else if image}
				<p>{image.problem}</p>
			{/if}
		</div>
	{/key}
{/if}

<style>
.image {
	display: grid;
	flex: 1;
	grid-template: minmax(0, 1fr) / minmax(0, 1fr);
	place-items: center;
	min-height: 0;
	padding: var(--spacing-4);
	outline: none;
}

img {
	max-width: 100%;
	max-height: 100%;
}

p {
	color: var(--color-text-muted);
}
</style>
