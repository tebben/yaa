<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { triggerLabel } from "../runs.ts";

// What started the run, with a way to the run that started it and to the
// run it waits for.
let {
	run,
	onrun,
}: {
	run: WorkflowRun;
	onrun?: ((run: string) => void) | undefined;
} = $props();
</script>

{triggerLabel(run)}
{#if onrun && (run.trigger.kind === "workflow" || run.trigger.kind === "test")}
	{@const parent = run.trigger.run}
	(<button type="button" class="link" onclick={() => onrun(parent)}>
		open it
	</button
	>)
{/if}
{#if onrun && run.waiting?.child}
	{@const child = run.waiting.child}
	·
	<button type="button" class="link" onclick={() => onrun(child)}>
		Open the run it waits for
	</button>
{/if}

<style>
.link {
	padding: 0;
	color: var(--color-accent);
	font: inherit;
}
</style>
