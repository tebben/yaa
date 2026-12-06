<script lang="ts">
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import type { SVGAttributes } from "svelte/elements";

// A worktree's state as a glyph, which differs by shape as well as colour
// (docs/design/ui.md): a turning arc, a dot in a ring, a plain dot, an
// alert, a check and a small open ring. It takes its colour from the text colour around it.
// Under way, it pulses; a running one under way shows as an open ring.
let {
	state,
	busy = false,
	class: className,
	...rest
}: {
	state: WorktreeState;
	busy?: boolean;
} & SVGAttributes<SVGSVGElement> = $props();
const shape = $derived(state === "running" && busy ? "idle" : state);
</script>

<svg
	viewBox="0 0 12 12"
	fill="none"
	stroke="currentColor"
	stroke-width="1.5"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	{...rest}
	class={[busy && "busy", className]}
>
	{#if shape === "running"}
		<circle class="opacity-25" cx="6" cy="6" r="4.25" />
		<circle
			class="spin"
			cx="6"
			cy="6"
			r="4.25"
			pathLength="100"
			stroke-dasharray="35 65"
		/>
	{:else if shape === "attention"}
		<circle cx="6" cy="6" r="2" fill="currentColor" stroke="none" />
		<circle cx="6" cy="6" r="4.5" stroke-width="1.25" />
	{:else if shape === "unread"}
		<circle cx="6" cy="6" r="3" fill="currentColor" stroke="none" />
	{:else if shape === "error"}
		<circle cx="6" cy="6" r="4.75" stroke-width="1.25" />
		<path d="M6 3.5v3" />
		<path d="M6 8.5h.01" />
	{:else if shape === "done"}
		<path d="M2.5 6.5l2.5 2.5l4.5-5.5" />
	{:else}
		<circle cx="6" cy="6" r="3" />
	{/if}
</svg>

<style>
.busy {
	animation: pulse 1s ease-in-out infinite alternate;
}

.spin {
	transform-origin: 6px 6px;
	animation: spin 1.2s linear infinite;
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}

@media (prefers-reduced-motion: reduce) {
	.spin {
		animation: none;
	}
}

@keyframes pulse {
	to {
		opacity: 0.3;
	}
}
</style>
