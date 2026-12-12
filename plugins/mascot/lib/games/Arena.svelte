<script lang="ts">
import type { SceneContext } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import { createArena } from "./arena.svelte.ts";
import { FIELD_H, FIELD_W, SHAFT_X } from "./field.ts";
import { MENU_H, MENU_W } from "./menu.svelte.ts";

// Yap's games over the whole window, the app dimmed behind: the menu, or a
// game's field of canvases, each scaled by whole device pixels.
let { scene, close }: { scene: SceneContext; close: () => void } = $props();

const arena = createArena(
	untrack(() => scene),
	untrack(() => close),
);

$effect(() => arena.dispose);
</script>

<div
	class={["arena", { peek: arena.peek }]}
	role="application"
	aria-label="Yap's games"
	tabindex="-1"
	{@attach scene.captureKeys}
	{@attach arena.root}
>
	<canvas
		class="menu"
		hidden={arena.screen === "game"}
		style:width="{MENU_W * arena.layout.menu}px"
		style:height="{MENU_H * arena.layout.menu}px"
		{@attach arena.menu}
	></canvas>
	<div
		class="field"
		hidden={arena.screen !== "game"}
		style:width="{FIELD_W * arena.layout.field}px"
		style:height="{FIELD_H * arena.layout.field}px"
		style:--shaft="{SHAFT_X * arena.layout.field}px"
	>
		<canvas class="layer" {@attach arena.world}></canvas>
		<canvas class="yap light" {@attach arena.light}></canvas>
		<canvas
			class={["yap", { blink: arena.blink }]}
			{@attach arena.sprite}
		></canvas>
		<canvas class="layer" {@attach arena.glow}></canvas>
		<canvas class="layer" {@attach arena.hud}></canvas>
	</div>
	{#if arena.peek}
		<p class="note">Peeking at yaa: Tab goes back to the game</p>
	{/if}
</div>

<style>
.arena {
	position: fixed;
	inset: 0;
	display: grid;
	place-items: center;
	background: color-mix(in srgb, var(--color-grid) 88%, transparent);
	pointer-events: auto;
	outline: none;
}

.arena.peek {
	background: color-mix(in srgb, var(--color-grid) 15%, transparent);
}

.arena > * {
	grid-area: 1 / 1;
}

.arena [hidden] {
	display: none;
}

.menu,
.layer {
	image-rendering: pixelated;
}

.field {
	position: relative;
}

.peek .field {
	opacity: 0.28;
}

.layer {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
}

.yap {
	position: absolute;
	top: 0;
	left: var(--shaft);
	image-rendering: pixelated;
}

.light {
	mix-blend-mode: screen;
}

.blink {
	opacity: 0.35;
}

.note {
	align-self: end;
	margin: 0 0 calc(var(--spacing-4) * 2);
	padding: var(--spacing-1) var(--spacing-3);
	border: var(--spacing-0_5) solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: var(--color-overlay);
	color: var(--color-text);
	font-size: var(--text-xs);
}
</style>
