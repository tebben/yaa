<script lang="ts">
import { Check } from "@lucide/svelte";
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { runTone, stageMarks } from "../runs.ts";

// The run's stages in a line: done ones ticked, the current one in its
// state's colour with the loop round, the rest muted.
let { run }: { run: WorkflowRun } = $props();
const marks = $derived(stageMarks(run));
const tone = $derived(runTone(run));
</script>

{#if marks.length > 0}
	<ol class="line" aria-label="Stages">
		{#each marks as { id, title, mark }, index (id)}
			{#if index > 0}
				<li class="sep" aria-hidden="true"></li>
			{/if}
			<li
				class="stage {mark} {mark === "now" ? tone : ""}"
				aria-current={mark === "now" ? "step" : undefined}
			>
				{#if mark === "done"}
					<Check size={12} />
				{/if}
				{title}
				{#if mark === "now" && run.round !== null}
					{run.round}
				{/if}
			</li>
		{/each}
	</ol>
{/if}

<style>
.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	margin: 0;
	padding: var(--spacing-2) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	list-style: none;
	font-size: var(--text-xs);
	white-space: nowrap;
	overflow: hidden;
}
.stage {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-text-muted);
}
.done {
	color: var(--color-text-soft);
}
.done :global(svg) {
	color: var(--color-state-done);
}
.now {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
.now.running {
	color: var(--color-state-running);
}
.now.attention {
	color: var(--color-state-attention);
}
.now.error {
	color: var(--color-state-error);
}
.sep {
	flex: 0 1 var(--spacing-3);
	min-width: var(--spacing-1);
	height: 1px;
	background: var(--color-border-strong);
}
</style>
