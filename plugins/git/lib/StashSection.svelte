<script lang="ts">
import { Button } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";
import SectionHeader from "./SectionHeader.svelte";
import StashRow from "./StashRow.svelte";

// The stashes made on this branch, or all of the repository's.
let {
	git,
	top = 0,
	bottom = 0,
	stacked = true,
}: {
	git: GitPanelController;
	top?: number;
	bottom?: number;
	stacked?: boolean;
} = $props();
const stashes = $derived(git.stashes);
</script>

{#snippet scope()}
	<Button
		variant="ghost"
		title="Which stashes show: the repository's worktrees share one list"
		onclick={stashes.toggleAll}
	>
		{stashes.all ? "All branches" : "This branch"}
	</Button>
{/snippet}

{#if git.shown("stashes")}
	<section aria-label="Stashes">
		<SectionHeader
			section="stashes"
			title="Stashes"
			count={stashes.shown.length}
			open={stashes.open}
			{top}
			{bottom}
			{stacked}
			ontoggle={stashes.toggle}
			actions={scope}
		/>
		{#if stashes.open}
			<ul
				style:--scroll-top={`calc(${top + 1} * var(--spacing-control))`}
				style:--scroll-bottom={`calc(${bottom} * var(--spacing-control))`}
			>
				{#each stashes.shown as stash (stash.hash)}
					<li><StashRow {git} {stash} /></li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
section {
	display: contents;
}
</style>
