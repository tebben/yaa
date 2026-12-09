<script lang="ts">
import { Button } from "@yaa/ui";
import type { ImageZoom } from "./image-zoom.svelte.ts";

let {
	url,
	name,
	identity,
	zoom,
}: {
	url: string;
	name: string;
	identity: string;
	zoom: ImageZoom;
} = $props();
const { width, height } = $derived(zoom.image);
const { scale, x, y } = $derived(zoom.view);
</script>

<div class="image">
	<div
		class={["stage", { panning: zoom.panning }]}
		tabindex="-1"
		{@attach zoom.attach}
	>
		<img
			src={url}
			alt={name}
			draggable="false"
			class={{ pixelated: zoom.pixelated }}
			style:width={width ? `${width}px` : undefined}
			style:height={height ? `${height}px` : undefined}
			style:visibility={zoom.ready ? undefined : "hidden"}
			style:transform="translate(calc(-50% + {x}px), calc(-50% + {y}px)) scale({scale})"
			onload={({ currentTarget: img }) => {
				if (img instanceof HTMLImageElement) zoom.loaded(identity, img);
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
</div>

<style>
.image {
	position: relative;
	display: grid;
	flex: 1;
	place-items: center;
	min-width: 0;
	min-height: 0;
	overflow: hidden;
}

.stage {
	position: absolute;
	inset: 0;
	overflow: hidden;
	outline: none;
	touch-action: none;
	user-select: none;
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
</style>
