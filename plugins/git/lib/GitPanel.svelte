<script lang="ts">
import List from "@lucide/svelte/icons/list";
import ListTree from "@lucide/svelte/icons/list-tree";
import type { PanelProps } from "@yaa/plugin-api/ui";
import { ContextMenu, IconButton } from "@yaa/ui";
import { untrack } from "svelte";
import BranchHeader from "./BranchHeader.svelte";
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
const staged = $derived(git.shown("staged"));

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
	<BranchHeader {git} header={context.header} />
	<UpdateRow {git} />
	<OperationBanner {git} />
	<ContextMenu label="Change actions" items={git.menu} class="changes-menu">
		<div class="changes" {@attach git.attachList}>
			<ConflictSection {git} {...git.stack("conflicts")} />
			{#if staged}
				<ChangeSection
					{git}
					section="staged"
					title="Staged changes"
					actions={viewToggle}
					{...git.stack("staged")}
				/>
			{/if}
			<ChangeSection
				{git}
				section="unstaged"
				title="Changes"
				actions={staged ? undefined : viewToggle}
				{...git.stack("unstaged")}
			/>
			{#if git.loaded && !git.hasChanges && git.isOpen("unstaged")}
				<p class="note">No changes.</p>
			{/if}
			<BranchSection {git} {...git.stack("branch")} />
			<StashSection {git} {...git.stack("stashes")} />
		</div>
	</ContextMenu>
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

.git :global(.changes-menu) {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
}

.changes {
	flex: 1;
	min-height: 0;
	overflow: auto;
}

.note {
	padding: var(--spacing-1) var(--spacing-3) var(--spacing-1)
		calc(var(--spacing-3) + var(--spacing-4));
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
