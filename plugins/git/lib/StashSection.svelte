<script lang="ts">
import { Button } from "@yaa/ui";
import type { GitPanelController } from "./git-panel.svelte.ts";
import SectionHeader from "./SectionHeader.svelte";
import StashRow from "./StashRow.svelte";

// The stashes made on this branch, or all of the repository's.
let { git }: { git: GitPanelController } = $props();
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

{#if stashes.count > 0}
	<section aria-label="Stashes">
		<SectionHeader
			title="Stashes"
			count={stashes.shown.length}
			open={stashes.open}
			ontoggle={stashes.toggle}
			actions={scope}
		/>
		{#if stashes.open}
			<ul>
				{#each stashes.shown as stash (stash.hash)}
					<li><StashRow {git} {stash} /></li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}
