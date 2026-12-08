<script lang="ts">
import { Button } from "@yaa/ui";
import type { EditorPanelController } from "./editor-panel.svelte.ts";

// The image the file on screen is or draws, which opens fitted into the panel
// and zooms and pans.
let { editor }: { editor: EditorPanelController } = $props();
const zoom = $derived(editor.zoom);
const { width, height } = $derived(zoom.image);
const { scale, x, y } = $derived(zoom.view);
</script>

{#if editor.read.current === "image" && editor.active?.path !== undefined}
	{@const path = editor.active.path}
	{@const image = editor.read.image}
	{#key path}
		<div class="image" tabindex="-1" {@attach editor.read.attach}>
			{#if image && "url" in image}
				<div class={["stage", { panning: zoom.panning }]} {@attach zoom.attach}>
					<img
						src={image.url}
						alt={path}
						draggable="false"
						class={{ pixelated: zoom.pixelated }}
						style:width="{width}px"
						style:height="{height}px"
						style:visibility={zoom.ready ? undefined : "hidden"}
						style:transform="translate(calc(-50% + {x}px), calc(-50% + {y}px)) scale({scale})"
						onload={({ currentTarget: img }) => {
							if (img instanceof HTMLImageElement)
								zoom.loaded(path, {
									width: img.naturalWidth,
									height: img.naturalHeight,
								});
						}}
					>
				</div>
				{#if zoom.ready}
					<div class="level">
						<span>{zoom.percent}</span>
						<Button variant="ghost" onclick={zoom.fit}>Fit</Button>
						<Button variant="ghost" onclick={zoom.actual}>100%</Button>
					</div>
				{/if}
			{:else if image}
				<p>{image.problem}</p>
			{/if}
		</div>
	{/key}
{/if}

<style>
.image {
	position: relative;
	display: grid;
	flex: 1;
	place-items: center;
	min-height: 0;
	overflow: hidden;
	outline: none;
}

.stage {
	position: absolute;
	inset: 0;
	overflow: hidden;
	/* The browser's own scrolling and pinch zoom would fight these. */
	touch-action: none;
}

.panning {
	cursor: grab;
}

.panning:active {
	cursor: grabbing;
}

img {
	position: absolute;
	top: 50%;
	left: 50%;
	max-width: none;
	user-select: none;
}

.pixelated {
	image-rendering: pixelated;
}

.level {
	position: absolute;
	right: var(--spacing-3);
	bottom: var(--spacing-3);
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	padding: var(--spacing-1) var(--spacing-1) var(--spacing-1) var(--spacing-2);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-chrome);
	font-size: var(--text-xs);
	color: var(--color-text-soft);
}

p {
	color: var(--color-text-muted);
}
</style>
