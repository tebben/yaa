<script lang="ts">
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import Square from "@lucide/svelte/icons/square";
import { Icon } from "@yaa/ui";

// Send, which is stop while the agent works.
let {
	running,
	hint,
	onsend,
	onstop,
}: {
	running: boolean;
	// Send's key, for the tooltip.
	hint: string | undefined;
	onsend: () => void;
	onstop: () => void;
} = $props();
</script>

{#if running}
	<button type="button" aria-label="Stop" title="Stop" onclick={onstop}>
		<Icon icon={Square} />
	</button>
{:else}
	<button
		type="button"
		class="primary"
		aria-label="Send"
		title={hint === undefined ? "Send" : `Send (${hint})`}
		onclick={onsend}
	>
		<Icon icon={ArrowUp} />
	</button>
{/if}

<style>
button {
	display: grid;
	place-items: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	border-radius: 50%;
	background: var(--color-selection);
	color: var(--color-text);
	outline-color: var(--color-focus);
}

button :global(svg) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.primary {
	background: var(--color-accent);
	color: var(--color-chrome);
}
</style>
