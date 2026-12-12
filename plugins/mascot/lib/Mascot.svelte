<script lang="ts">
import type { SceneProps } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import Arena from "./games/Arena.svelte";
import { createMascot } from "./mascot.svelte.ts";
import Speech from "./Speech.svelte";

// Yap over the window: the decorations and what there is to play with while played, its light,
// its pixels and bloom, its smoke, a camera's flash, what takes the pointer and keys, its hearts
// while played, what it says, and its games. A scene's context is fixed while it is open.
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
{#if mascot.decorated}
	<canvas class="decor" {@attach mascot.decor}></canvas>
{/if}
{#if mascot.controlled}
	<canvas class="play" {@attach mascot.play}></canvas>
{/if}
<div class="stage" style:transform={mascot.shake}>
	<canvas class="light" {@attach mascot.light}></canvas>
	<canvas class="sprite" {@attach mascot.sprite}></canvas>
</div>
<canvas class="haze" {@attach mascot.haze}></canvas>
{#if mascot.flash > 0}
	<div class="flash" style:opacity={mascot.flash}></div>
{/if}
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
{#if mascot.controlled}
	<canvas
		class={["hud", { faded: mascot.hudFaded }]}
		{@attach mascot.hud}
	></canvas>
{/if}
{#if mascot.bubble && mascot.bubble.text !== ""}
	<Speech bubble={mascot.bubble} speech={mascot.speech} />
{/if}
{#if mascot.games}
	<Arena {scene} close={mascot.closeGames} />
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

.decor,
.play,
.haze {
	position: fixed;
	top: 0;
	left: 0;
	image-rendering: pixelated;
	pointer-events: none;
}

.flash {
	position: fixed;
	inset: 0;
	background: var(--color-text);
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

.hud {
	position: fixed;
	top: var(--spacing-3);
	left: var(--spacing-3);
	image-rendering: pixelated;
	pointer-events: none;
}

.hud.faded {
	opacity: 0.25;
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
</style>
