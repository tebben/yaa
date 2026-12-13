<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import type { ViewWorkflows } from "@yaa/plugin-api/ui";
import { Button } from "@yaa/ui";
import { askShown } from "../runs.ts";

// What an Ask shows beside its form: where to look at the worktree's
// changes or chat, a step's output, or a plugin's view of it.
let {
	run,
	view,
	onopen,
}: {
	run: WorkflowRun;
	view: ViewWorkflows["view"];
	// Opens the worktree; none where it is open already.
	onopen: (() => void) | undefined;
} = $props();
const shown = $derived(askShown(run, run.waiting?.ask?.show ?? []));
</script>

{#each shown as one, index (index)}
	{#if one.kind === "worktree"}
		<p class="line">
			Look at the {one.what} in the worktree.
			{#if onopen && run.worktree}
				<Button variant="ghost" onclick={onopen}>Open worktree</Button>
			{/if}
		</p>
	{:else if one.kind === "output"}
		<h3 class="heading">{one.title}</h3>
		<pre class="block">{one.text}</pre>
	{:else}
		<div
			class="view"
			{@attach view(one.view, {
				run: { id: run.id, workflow: run.workflow.id, project: run.project },
				step: one.step,
				output: one.output,
			})}
		></div>
	{/if}
{/each}

<style>
.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	margin: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.heading {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.block {
	max-height: 12rem;
	margin: 0;
	padding: var(--spacing-2);
	overflow: auto;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-chrome);
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	white-space: pre-wrap;
}
.view {
	min-height: 0;
}
</style>
