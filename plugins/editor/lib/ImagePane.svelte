<script lang="ts">
import type { EditorPanelController } from "./editor-panel.svelte.ts";
import ImageCanvas from "./ImageCanvas.svelte";

let { editor }: { editor: EditorPanelController } = $props();
</script>

{#if editor.read.current === "image" && editor.active?.path !== undefined}
	{@const path = editor.active.path}
	{@const image = editor.read.image}
	{#key path}
		<div class="image" tabindex="-1" {@attach editor.read.attach}>
			{#if image && "url" in image}
				<ImageCanvas
					url={image.url}
					name={path}
					identity={path}
					zoom={editor.zoom}
				/>
			{:else if image}
				<p>{image.problem}</p>
			{/if}
		</div>
	{/key}
{/if}

<style>
.image {
	display: flex;
	flex: 1;
	min-height: 0;
	outline: none;
}

p {
	align-self: center;
	margin: auto;
	color: var(--color-text-muted);
}
</style>
