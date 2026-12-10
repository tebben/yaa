<script lang="ts">
import type { WorktreeState } from "@yaa/contracts/worktree-state";
import type { SVGAttributes } from "svelte/elements";

// A worktree's state as a glyph, which differs by shape as well as colour
// (docs/design/ui.md): a turning arc, a dot in a ring, a plain dot, a filled
// alert, a filled check and a small open ring. It takes its colour from the
// text colour around it; the filled ones cut their mark out, so it shows on
// any background. Under way, it pulses; a running one under way shows as an
// open ring.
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
const id = $props.id();
const cut = `${id}-cut`;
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
	{:else if shape === "error" || shape === "done"}
		<mask id={cut}>
			<rect width="12" height="12" fill="white" stroke="none" />
			{#if shape === "error"}
				<path d="M6 3.5v2.75M6 8.5h.01" stroke="black" />
			{:else}
				<path d="M3.75 6.1l1.5 1.5l3-3.35" stroke="black" />
			{/if}
		</mask>
		<circle
			cx="6"
			cy="6"
			r="5.25"
			fill="currentColor"
			stroke="none"
			mask="url(#{cut})"
		/>
	{:else}
		<circle cx="6" cy="6" r="2.25" />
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
