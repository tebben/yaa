<script lang="ts">
import {
	createResizeHandle,
	type ResizeOptions,
} from "./resize-handle.svelte.ts";

let {
	label,
	controls,
	...options
}: ResizeOptions & {
	label: string;
	controls: string;
} = $props();
const handle = createResizeHandle(() => options);
</script>

<svelte:window onblur={handle.finish} />

<button
	type="button"
	role="slider"
	aria-label={label}
	aria-controls={controls}
	aria-valuemin={options.min}
	aria-valuemax={options.max}
	aria-valuenow={options.value}
	aria-valuetext={`${Math.round(options.value)} pixels`}
	class="resize-handle absolute inset-y-0 right-0 z-10 m-0 h-full w-1 min-w-0 translate-x-1/2 cursor-col-resize touch-none appearance-none rounded-none border-0 bg-transparent p-0 outline-none"
	data-dragging={handle.dragging || undefined}
	{@attach handle.attach}
	onpointerdown={handle.start}
	onpointermove={handle.move}
	onpointerup={handle.end}
	onpointercancel={handle.end}
	onlostpointercapture={handle.end}
	ondblclick={handle.reset}
	onkeydown={handle.key}
></button>
{#if handle.dragging}
	<div
		class="fixed inset-0 z-50 cursor-col-resize select-none"
		aria-hidden="true"
	></div>
{/if}

<style>
.resize-handle:hover {
	background-color: var(--color-accent);
	transition-property: background-color;
	transition-timing-function: ease-in-out;
	transition-duration: var(--dv-active-sash-transition-duration, 0.1s);
	transition-delay: var(--dv-active-sash-transition-delay, 0.5s);
}

.resize-handle:focus-visible,
.resize-handle[data-dragging] {
	background-color: var(--color-accent);
	transition: none;
}
</style>
