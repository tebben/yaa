<script lang="ts">
import type { SceneProps } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import { createMascot } from "./mascot.svelte.ts";

// Yap over the window: its light, its pixels and bloom, what takes the
// pointer and keys, and what it says. A scene's context is fixed while it
// is open.
let { scene }: SceneProps = $props();

const mascot = createMascot(untrack(() => scene));

$effect(() => mascot.dispose);
</script>

{#if mascot.pool}
	<div
		class="pool"
		style:left="{mascot.pool.x}px"
		style:top="{mascot.pool.y}px"
		style:--tone={mascot.pool.tone}
		style:--glow={mascot.pool.glow}
	></div>
{/if}
<div class="stage" style:transform={mascot.shake}>
	<canvas class="light" {@attach mascot.light}></canvas>
	<canvas class="sprite" {@attach mascot.sprite}></canvas>
</div>
<button
	type="button"
	class={["handle", { controlled: mascot.controlled }]}
	tabindex="-1"
	aria-label={mascot.controlled
		? "Yap, which you are playing: Escape gives it back"
		: "Yap: click to play, drag to throw"}
	style:left="{mascot.spot.left}px"
	style:top="{mascot.spot.top}px"
	style:width="{mascot.spot.width}px"
	style:height="{mascot.spot.height}px"
	{@attach scene.captureKeys}
	{@attach mascot.handle}
	onpointerdown={mascot.pointerDown}
	onpointermove={mascot.pointerMove}
	onpointerup={mascot.pointerUp}
	onpointercancel={mascot.pointerUp}
	onkeydown={mascot.keyDown}
	onkeyup={mascot.keyUp}
	onfocusout={mascot.focusOut}
></button>
{#if mascot.bubble && mascot.bubble.text !== ""}
	<p
		class={["bubble", { below: mascot.bubble.below }]}
		style:left="{mascot.bubble.left}px"
		style:top="{mascot.bubble.top}px"
		style:--tail="{mascot.bubble.tail}px"
		{@attach mascot.speech}
	>
		{mascot.bubble.text}
	</p>
{/if}

<style>
.pool {
	position: fixed;
	width: calc(var(--spacing-4) * 40);
	aspect-ratio: 1;
	translate: -50% -50%;
	border-radius: 50%;
	background: radial-gradient(
		closest-side,
		color-mix(in srgb, var(--tone) calc(14% * var(--glow)), transparent),
		color-mix(in srgb, var(--tone) calc(5% * var(--glow)), transparent) 40%,
		transparent
	);
	mix-blend-mode: screen;
	pointer-events: none;
}

.stage {
	position: fixed;
	inset: 0;
	pointer-events: none;
}

.stage canvas {
	position: absolute;
	inset: 0;
	image-rendering: pixelated;
}

.light {
	mix-blend-mode: screen;
}

.handle {
	position: fixed;
	padding: 0;
	border: 0;
	background: none;
	pointer-events: auto;
	cursor: grab;
	outline: none;
}

.handle:active {
	cursor: grabbing;
}

.handle.controlled {
	cursor: default;
}

.bubble {
	position: fixed;
	max-width: calc(var(--spacing-4) * 14);
	margin: 0;
	padding: var(--spacing-1) var(--spacing-2);
	border: var(--spacing-0_5) solid var(--color-tone-blue);
	background: var(--color-chrome);
	color: var(--color-text);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	white-space: pre-wrap;
	pointer-events: none;
}

/* The tail: a square turned on its corner, half over the border. */
.bubble::after {
	content: "";
	position: absolute;
	left: calc(var(--tail) - var(--spacing-1));
	bottom: calc(var(--spacing-1) * -1 - var(--spacing-0_5));
	width: var(--spacing-2);
	height: var(--spacing-2);
	border-right: var(--spacing-0_5) solid var(--color-tone-blue);
	border-bottom: var(--spacing-0_5) solid var(--color-tone-blue);
	background: var(--color-chrome);
	rotate: 45deg;
}

.bubble.below::after {
	top: calc(var(--spacing-1) * -1 - var(--spacing-0_5));
	bottom: auto;
	rotate: 225deg;
}
</style>
