<script lang="ts">
import List from "@lucide/svelte/icons/list";
import ListTree from "@lucide/svelte/icons/list-tree";
import type { PanelProps } from "@yaa/plugin-api/ui";
import { IconButton } from "@yaa/ui";
import { untrack } from "svelte";
import BranchBar from "./BranchBar.svelte";
import BranchSection from "./BranchSection.svelte";
import ChangeSection from "./ChangeSection.svelte";
import CommitBox from "./CommitBox.svelte";
import ConflictSection from "./ConflictSection.svelte";
import GitStatus from "./GitStatus.svelte";
import { createGitPanel } from "./git-panel.svelte.ts";
import OperationBanner from "./OperationBanner.svelte";
import Question from "./Question.svelte";
import StashSection from "./StashSection.svelte";
import UpdateRow from "./UpdateRow.svelte";

let { panel }: PanelProps = $props();
const context = untrack(() => panel);
const git = createGitPanel(context);
// Only staged changes get a section of their own when there are any.
const staged = $derived(git.count("staged") > 0);

const openTerminal = async () => {
	context.terminals.show(await context.terminals.create());
};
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

<section class="git" aria-label="Git changes" {@attach git.repo.attachView}>
	<BranchBar {git} />
	<UpdateRow {git} />
	<div class="changes" {@attach git.attachList}>
		<OperationBanner {git} />
		<ConflictSection {git} />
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
		{#if git.loaded && !git.hasChanges}
			<p class="note">No changes.</p>
		{/if}
		<BranchSection {git} />
		<StashSection {git} />
	</div>
	<GitStatus {git} onterminal={openTerminal} />
	<Question {git} />
	<!-- While git is stopped, the banner's Continue makes the commit. -->
	{#if !git.repo.state?.operation}
		<CommitBox {git} />
	{/if}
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
</style>
