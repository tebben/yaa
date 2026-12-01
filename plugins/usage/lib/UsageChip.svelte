<script lang="ts">
import Gauge from "@lucide/svelte/icons/gauge";
import type { FooterItemProps } from "@yaa/plugin-api/ui";
import { Icon, TooltipButton } from "@yaa/ui";
import { untrack } from "svelte";
import { createUsageChip } from "./usage-chip.svelte.ts";

// The worktree's tokens and agent time, broken down by provider and model in
// the tooltip.
let { item }: FooterItemProps = $props();
const chip = createUsageChip(untrack(() => item));
</script>

{#snippet detail()}
	<span class="total">{chip.total}</span>
	<dl>
		{#each chip.breakdown as row (row.key)}
			<dt>{row.name}</dt>
			<dd>{row.figures}</dd>
		{/each}
	</dl>
{/snippet}

{#if chip.problem}
	<span class="problem" title={chip.problem}>Usage unavailable</span>
{:else if chip.label}
	<span class="chip">
		<TooltipButton
			label="Usage of this worktree"
			shortcut={undefined}
			side="top"
			{detail}
		>
			<Icon icon={Gauge} />
			{chip.label}
		</TooltipButton>
	</span>
{/if}

<style>
.chip {
	display: flex;
	flex-shrink: 0;
}

.chip :global(button) {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	outline-color: var(--color-focus);
}

.chip :global(svg) {
	width: var(--spacing-3);
	height: var(--spacing-3);
}

.total,
dd {
	color: var(--color-text-soft);
}

dl {
	margin-top: var(--spacing-1);
}

dd {
	margin-bottom: var(--spacing-1);
}

.problem {
	flex-shrink: 0;
	color: var(--color-state-error);
}
</style>
