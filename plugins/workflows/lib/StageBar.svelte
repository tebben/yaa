<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { runTone, stageMarks } from "../runs.ts";

// A run's stages as a 4px bar: done stages in the done colour, the current
// one in the run's state colour, the rest hollow.
let { run }: { run: WorkflowRun } = $props();
const marks = $derived(stageMarks(run));
const tone = $derived(runTone(run));
</script>

{#if marks.length > 0}
	<ol class="bar" aria-label="Stages">
		{#each marks as { id, title, mark } (id)}
			<li class="segment {mark} {mark === "now" ? tone : ""}" {title}></li>
		{/each}
	</ol>
{/if}

<style>
.bar {
	display: flex;
	gap: var(--spacing-1);
	margin: 0;
	padding: 0;
	list-style: none;
}
.segment {
	flex: 1;
	height: 4px;
	border-radius: 2px;
	background: var(--color-border);
}
.done {
	background: var(--color-state-done);
}
.now.running {
	background: var(--color-state-running);
}
.now.attention {
	background: var(--color-state-attention);
}
.now.error {
	background: var(--color-state-error);
}
.now.idle {
	background: var(--color-state-idle);
}
.now.done {
	background: var(--color-state-done);
}
</style>
