<script lang="ts">
import Hourglass from "@lucide/svelte/icons/hourglass";
import type { FooterItemProps } from "@yaa/plugin-api/ui";
import { CardButton, Icon } from "@yaa/ui";
import { untrack } from "svelte";
import LimitsCard from "./LimitsCard.svelte";
import { createLimitsChip } from "./limits-chip.svelte.ts";

// How close the worktree's active chat is to its subscription's limits, with
// every subscription on the machine in its card.
let { item }: FooterItemProps = $props();
const limits = createLimitsChip(untrack(() => item));
</script>

{#snippet card()}
	<LimitsCard
		machine={limits.machine}
		cards={limits.cards}
		updated={limits.updated}
		problem={limits.problem}
		refreshing={limits.refreshing}
		onrefresh={() => void limits.refresh()}
	/>
{/snippet}

{#if limits.shown}
	<span class={["chip", limits.chip?.level]}>
		<CardButton
			label={limits.chip
				? `Subscription limits: ${limits.chip.text}`
				: "Subscription limits"}
			side="top"
			{card}
		>
			<Icon icon={Hourglass} />
			{#if limits.chip}
				{limits.chip.text}
			{/if}
		</CardButton>
	</span>
{/if}

<style>
.chip {
	display: flex;
	flex-shrink: 0;
}

.chip :global(button) {
	display: flex;
	outline-color: var(--color-focus);
}

.warning {
	color: var(--color-state-attention);
}

.reached {
	color: var(--color-state-error);
}
</style>
