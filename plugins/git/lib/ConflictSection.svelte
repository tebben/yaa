<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { conflictText } from "@yaa/contracts/conflicts";
import { IconButton } from "@yaa/ui";
import ChangeMark from "./ChangeMark.svelte";
import FileName from "./FileName.svelte";
import type { GitPanelController } from "./git-panel.svelte.ts";
import ListRow from "./ListRow.svelte";
import SectionHeader from "./SectionHeader.svelte";

// The files with conflicts, each opening in the merge view.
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
const files = $derived(git.conflicts.files);
const open = $derived(git.isOpen("conflicts"));
</script>

{#if files.length > 0 && git.repo.state}
	{@const sides = git.repo.state.sides}
	<section aria-label="Conflicts">
		<SectionHeader
			section="conflicts"
			title="Conflicts"
			count={files.length}
			{open}
			{top}
			{bottom}
			{stacked}
			ontoggle={() => git.toggleSection("conflicts")}
		/>
		{#if open}
			<ul
				style:--scroll-top={`calc(${top + 1} * var(--spacing-control))`}
				style:--scroll-bottom={`calc(${bottom} * var(--spacing-control))`}
			>
				{#each files as file (file.path)}
					<li>
						<ListRow
							title={file.path}
							data-section="conflicts"
							data-path={file.path}
							onclick={(event) =>
								git.conflicts.open(file.path, event.detail === 0)}
							ondblclick={() => git.conflicts.open(file.path, true, true)}
						>
							<FileName
								path={file.path}
								note={conflictText(file.conflict, sides)}
							/>
							{#snippet actions()}
								<IconButton
									size="row"
									icon={Sparkles}
									label={`Resolve ${file.path} with agent`}
									shortcut={git.keysFor("git.resolveWithAgent")}
									onclick={() => git.conflicts.resolveWithAgent([file.path])}
								/>
								<IconButton
									size="row"
									icon={Check}
									label={`Mark ${file.path} resolved`}
									shortcut={git.keysFor("git.markResolved")}
									disabled={git.repo.busy}
									onclick={() => git.conflicts.markResolved(file.path)}
								/>
							{/snippet}
							{#snippet mark()}
								<ChangeMark status="unmerged" />
							{/snippet}
						</ListRow>
					</li>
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
