<script lang="ts">
import Zap from "@lucide/svelte/icons/zap";
import { Icon } from "@yaa/ui";
import type { FlashController } from "./flash.svelte.ts";
import { FLASH_LAYER } from "./screen-text.ts";

let { flash }: { flash: FlashController } = $props();

const layer = { [FLASH_LAYER]: "" };
</script>

<!-- What flash read of the screen goes out of date. -->
<svelte:window
	onblur={flash.close}
	onresize={flash.close}
	onpointerdown={flash.close}
/>

{#if flash.open}
	<div class="pointer-events-none fixed inset-0 z-50" {...layer}>
		<svg class="absolute inset-0 size-full" aria-hidden="true">
			<path class="dim" d={flash.backdrop} fill-rule="evenodd" />
		</svg>
		{#each flash.matches as match (match.id)}
			<div
				class={["match", match.nearest && "nearest"]}
				style:left="{match.rect.left}px"
				style:top="{match.rect.top}px"
				style:width="{match.rect.width}px"
				style:height="{match.rect.height}px"
			></div>
			{#if match.label}
				<div
					class="label"
					style:left="{match.label.left}px"
					style:top="{match.label.middle}px"
				>
					{match.label.text}
				</div>
			{/if}
		{/each}
		<div
			class="absolute bottom-footer left-1/2 mb-3 flex h-control -translate-x-1/2 items-center gap-2 rounded-control border border-border-strong bg-overlay px-3 shadow-overlay"
			role="status"
		>
			<Icon icon={Zap} class="size-3.5 text-accent" />
			<span class="font-mono">{flash.pattern}<span class="caret"></span></span>
			<span class="text-xs text-text-muted tabular-nums">{flash.status}</span>
		</div>
	</div>
{/if}
{#if flash.glide}
	{#key flash.glide}
		<div
			class="glide pointer-events-none fixed z-50"
			aria-hidden="true"
			{...layer}
			{@attach flash.glider}
		></div>
	{/key}
{/if}

<style>
.dim {
	fill: color-mix(in oklab, var(--color-chrome) 55%, transparent);
}

.match {
	position: absolute;
	border-radius: var(--radius-chip);
	background-color: color-mix(in oklab, var(--color-accent) 22%, transparent);
}

.match.nearest {
	background-color: color-mix(in oklab, var(--color-accent) 40%, transparent);
}

.label {
	position: absolute;
	/* Centred on its line's middle by a whole number of pixels, not by a
	   transform, which can land between pixels. */
	margin-top: calc(var(--spacing-4_5) / -2);
	display: flex;
	align-items: center;
	justify-content: center;
	min-width: var(--spacing-4_5);
	height: var(--spacing-4_5);
	padding: 0 var(--spacing-1);
	border-radius: var(--radius-chip);
	background-color: var(--color-accent);
	box-shadow: 0 0 0 1px var(--color-surface);
	color: var(--color-surface);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-weight: 600;
	line-height: 1;
}

.caret {
	display: inline-block;
	width: 1px;
	height: 1em;
	margin-left: 1px;
	vertical-align: text-bottom;
	background-color: var(--color-accent);
}

.glide {
	border-radius: var(--radius-chip);
	background-color: color-mix(in oklab, var(--color-accent) 45%, transparent);
}

.glide[data-pulse] {
	border: 1px solid var(--color-accent);
	background-color: color-mix(in oklab, var(--color-accent) 18%, transparent);
}
</style>
