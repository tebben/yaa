<script lang="ts">
import List from "@lucide/svelte/icons/list";
import ListTree from "@lucide/svelte/icons/list-tree";
import type { PanelProps } from "@yaa/plugin-api/ui";
import { IconButton } from "@yaa/ui";
import { untrack } from "svelte";
import ChangeSection from "./ChangeSection.svelte";
import CommitBox from "./CommitBox.svelte";
import DiscardQuestion from "./DiscardQuestion.svelte";
import { createGitPanel } from "./git-panel.svelte.ts";

let { panel }: PanelProps = $props();
const git = createGitPanel(untrack(() => panel));
// Only staged changes get a section of their own when there are any.
const staged = $derived(git.count("staged") > 0);
</script>

{#snippet viewToggle()}
	<IconButton
		size="row"
		icon={git.tree ? List : ListTree}
		label={git.tree ? "Show as list" : "Show as tree"}
		shortcut={panel.commands.keysFor("git.toggleView")}
		onclick={git.toggleTree}
	/>
{/snippet}

<section class="git" aria-label="Git changes">
	<div class="changes" {@attach git.attachList}>
		{#if staged}
			<ChangeSection
				{git}
				section="staged"
				title="Staged"
				actions={viewToggle}
			/>
		{/if}
		<ChangeSection
			{git}
			section="unstaged"
			title="Unstaged"
			actions={staged ? undefined : viewToggle}
		/>
		{#if git.loaded && !staged && git.count("unstaged") === 0}
			<p class="note">No changes.</p>
		{/if}
	</div>
	{#if git.problem}
		<p class="note problem" role="alert">{git.problem}</p>
	{/if}
	<DiscardQuestion {git} />
	<CommitBox {git} />
</section>

<style>
.git {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}

.changes {
	flex: 1;
	min-height: 0;
	overflow: auto;
	/* No space at the top: a section's heading sticks below it, and the rows
	   would show through. */
	padding-bottom: var(--spacing-1);
}

.note {
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

.problem {
	max-height: 30%;
	overflow: auto;
	color: var(--color-state-error);
	white-space: pre-wrap;
}
</style>
