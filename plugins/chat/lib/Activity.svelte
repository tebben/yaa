<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import { type Block, duration, formatDuration, summarize } from "./activity.ts";
import ThinkingRow from "./ThinkingRow.svelte";
import ToolRow from "./ToolRow.svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What the agent did between its words, as rows: open while it works, and one
// line once it has gone on to write, which opens on request. With thinking
// expanded, a group that holds some stays open.
let {
	block,
	active,
	view,
}: {
	block: Extract<Block, { kind: "activity" }>;
	// Whether the agent still works on it.
	active: boolean;
	view: TranscriptView;
} = $props();

// A group shares its first item's number, so its own state is kept apart.
const key = $derived(-block.key - 1);
const unfolded = $derived(
	active ||
		(view.expandThinking &&
			block.items.some(({ kind }) => kind === "thinking")),
);
const open = $derived(view.isOpen(key, unfolded));
const took = $derived(formatDuration(duration(block.items)));
</script>

<div class="activity">
	<button
		type="button"
		class="summary"
		data-nav
		aria-expanded={open}
		onclick={() => view.toggle(key, unfolded)}
	>
		<Icon icon={open ? ChevronDown : ChevronRight} />
		<span class="what">
			{active ? "Working" : "Worked"}{took && !active ? ` for ${took}` : ""}
		</span>
		<span class="meta">{summarize(block.items)}</span>
	</button>
	{#if open}
		<div class="rows">
			{#each block.items as item (item.key)}
				{#if item.kind === "thinking"}
					<ThinkingRow
						{item}
						{view}
						streaming={active && item === block.items.at(-1)}
					/>
				{:else}
					<ToolRow {item} {view} {active} />
				{/if}
			{/each}
		</div>
	{/if}
</div>

<style>
.activity {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
}

.summary {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
	outline-color: var(--color-focus);
}

.summary:hover {
	color: var(--color-text-soft);
}

.summary :global(svg) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.what {
	flex: none;
	font-variant-numeric: tabular-nums;
}

.meta {
	overflow: hidden;
	font-variant-numeric: tabular-nums;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.rows {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	padding-left: var(--spacing-0_5);
}
</style>
