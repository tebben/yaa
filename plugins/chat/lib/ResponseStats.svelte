<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import type { TranscriptView } from "./transcript-view.svelte.ts";
import { statsLine, type TurnStats, tokenDetail } from "./turn-stats.ts";

// What a response used, under it: the model, the tokens, the time and the
// cost where the agent reports one. Shown while the response is pointed at or
// focused, and always once opened for the tokens told apart.
let {
	stats,
	key,
	view,
}: { stats: TurnStats; key: number; view: TranscriptView } = $props();

// A response shares its number with the message, so its own is kept apart.
const state = $derived(-key - 1);
const open = $derived(view.isOpen(state, false));
const line = $derived(statsLine(stats));
</script>

{#if line !== ""}
	<div class={["stats", { open }]}>
		<button
			type="button"
			data-nav
			aria-expanded={open}
			onclick={() => view.toggle(state, false)}
		>
			{line}
			<Icon icon={open ? ChevronDown : ChevronRight} />
		</button>
		{#if open && stats.tokens}
			<span class="detail">{tokenDetail(stats.tokens)}</span>
		{/if}
	</div>
{/if}

<style>
.stats {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	margin-top: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	opacity: 0;
}

.stats:focus-within,
.stats.open,
:global(.response:hover) .stats {
	opacity: 1;
}

button {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	outline-color: var(--color-focus);
}

button:hover {
	color: var(--color-text-soft);
}

button :global(svg) {
	width: var(--spacing-3);
	height: var(--spacing-3);
}
</style>
