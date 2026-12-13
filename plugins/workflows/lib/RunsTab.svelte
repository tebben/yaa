<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import RunRow from "./RunRow.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";

// The workflow's runs, newest first; a click opens one.
let {
	section,
	runs,
}: { section: WorkflowsSection; runs: readonly WorkflowRun[] } = $props();
</script>

<div class="runs">
	{#each runs as run (run.id)}
		<RunRow
			{run}
			project={section.projectName(run.project)}
			selected={false}
			onclick={() => section.openRun(run.id)}
		/>
	{:else}
		<p class="empty">No runs yet.</p>
	{/each}
</div>

<style>
.runs {
	display: flex;
	flex: 1;
	flex-direction: column;
	width: var(--spacing-settings-page);
	max-width: 100%;
	min-height: 0;
	margin: 0 auto;
	padding: var(--spacing-4);
	overflow-y: auto;
}
.empty {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
