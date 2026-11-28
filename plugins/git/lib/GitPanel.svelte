<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";
import { Button } from "@yaa/ui";
import { untrack } from "svelte";
import ChangeSection from "./ChangeSection.svelte";
import CommitBox from "./CommitBox.svelte";
import DiscardQuestion from "./DiscardQuestion.svelte";
import { createGitPanel } from "./git-panel.svelte.ts";

let { panel }: PanelProps = $props();
const git = createGitPanel(untrack(() => panel));
</script>

<section class="git" aria-label="Git changes">
	<div class="toolbar">
		<Button onclick={git.toggleTree}>{git.tree ? "List" : "Tree"}</Button>
		<Button
			disabled={git.busy || git.count("unstaged") === 0}
			onclick={git.stageAll}
			>Stage all</Button
		>
	</div>
	{#if git.problem}
		<p class="problem">{git.problem}</p>
	{/if}
	<div class="changes" {@attach git.attachList}>
		<ChangeSection {git} section="staged" title="Staged" />
		<ChangeSection {git} section="unstaged" title="Unstaged" />
	</div>
	<DiscardQuestion {git} />
	<CommitBox {git} />
</section>

<style>
.git {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	height: 100%;
	overflow: auto;
	padding: var(--spacing-3);
}

.toolbar {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
}

.changes {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}

.problem {
	color: var(--color-state-error);
}
</style>
