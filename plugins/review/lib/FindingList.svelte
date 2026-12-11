<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import FindingRow from "./FindingRow.svelte";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// The list by what is left to do: open first, then what is done, each
// under a heading that folds.
let { panel }: { panel: ReviewPanelController } = $props();
</script>

{#each panel.groups as group (group.key)}
	{@const folded = panel.isFolded(group.key)}
	<section aria-label={group.title}>
		<button
			type="button"
			class="heading"
			aria-expanded={!folded}
			disabled={group.items.length === 0}
			onclick={() => panel.toggleFold(group.key)}
		>
			<Icon
				icon={folded ? ChevronRight : ChevronDown}
				class="size-3.5 shrink-0"
			/>
			<span>{group.title}</span>
			<span class="count">{group.items.length}</span>
		</button>
		{#if !folded}
			<ul>
				{#each group.items as annotation (annotation.id)}
					<li><FindingRow {panel} {annotation} file={false} /></li>
				{/each}
			</ul>
			{#if group.key === "open" && group.items.length === 0}
				<p class="note">
					{panel.filtered
						? "Nothing open matches the filter."
						: "Nothing open."}
				</p>
			{/if}
		{/if}
	</section>
{/each}

<style>
section + section {
	margin-top: var(--spacing-3);
}

.heading {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	width: 100%;
	padding: var(--spacing-1) var(--spacing-2);
	border-radius: var(--radius-control);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-align: left;
	outline-color: var(--color-focus);
}

.heading:focus-visible {
	color: var(--color-text);
	outline-style: solid;
	outline-width: 1px;
}

.heading:hover:enabled {
	color: var(--color-text);
}

.count {
	margin-left: auto;
	font-weight: normal;
	font-variant-numeric: tabular-nums;
}

ul {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	margin-top: var(--spacing-0_5);
}

.note {
	padding: var(--spacing-1) var(--spacing-2) var(--spacing-1) var(--spacing-4_5);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
