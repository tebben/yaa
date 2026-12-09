<script lang="ts">
import type { PanelContext } from "@yaa/plugin-api/ui";
import type { EditorSettings } from "./editor-options.ts";
import type { Merge } from "./merge.svelte.ts";
import { mergePane, type PaneSide } from "./merge-pane.svelte.ts";

// Both sides of the conflicted file, named by their branches, and between
// them, when asked for, what both started from.
let {
	merge,
	worktree,
	settings,
	jumpText,
}: {
	merge: Merge;
	worktree: string;
	settings: () => EditorSettings;
	jumpText: PanelContext["jumpText"];
} = $props();
const panes = $derived<PaneSide[]>(
	merge.base ? ["current", "base", "incoming"] : ["current", "incoming"],
);
</script>

{#if merge.file}
	{@const { sides, texts } = merge.file}
	<div class="sides">
		{#each panes as side (side)}
			<section class="side">
				<h3>
					<span class={["dot", side]}></span>
					{side === "base" ? "Common ancestor" : sides[side]}
				</h3>
				{#if texts[side] === undefined}
					<p class="note">No version of the file here.</p>
				{:else}
					{#key texts[side]}
						<div
							class="code"
							{@attach mergePane(merge, side, { worktree, settings, jumpText })}
						></div>
					{/key}
				{/if}
			</section>
		{/each}
	</div>
{/if}

<style>
.sides {
	display: flex;
	flex: 2;
	min-height: 0;
	border-bottom: 1px solid var(--color-border-strong);
}

.side {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.side + .side {
	border-left: 1px solid var(--color-border-strong);
}

h3 {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	height: var(--spacing-control);
	padding: 0 var(--spacing-3);
	overflow: hidden;
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	white-space: nowrap;
}

.dot {
	flex: none;
	width: var(--spacing-2);
	height: var(--spacing-2);
	border-radius: var(--radius-chip);
	background: var(--color-text-muted);
}

.current {
	background: var(--color-state-running);
}

.incoming {
	background: var(--color-state-done);
}

.code {
	flex: 1;
	min-height: 0;
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
}

/* Too narrow for two sides: the merged text alone, which has the buttons. */
@container (max-width: 560px) {
	.sides {
		display: none;
	}
}
</style>
