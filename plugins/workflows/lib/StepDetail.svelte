<script lang="ts">
import type { WorkflowCatalog } from "@yaa/contracts/workflow";
import type { StepRun, WorkflowRun } from "@yaa/contracts/workflow-run";
import type { ViewWorkflows } from "@yaa/plugin-api/ui";
import { showValue } from "../runs.ts";

// One step as it ran: why it failed, its settings as the run's definition
// has them, its output, drawn by its plugin's view when it has one, and its
// log.
let {
	run,
	step,
	catalog,
	view,
}: {
	run: WorkflowRun;
	step: StepRun;
	catalog: WorkflowCatalog;
	view: ViewWorkflows["view"];
} = $props();
const definition = $derived(run.definition.steps[step.step]);
const settings = $derived(definition?.with);
const drawnBy = $derived(
	definition?.type === "plugin"
		? catalog.steps.find(({ id }) => id === definition.uses)?.view
		: undefined,
);
</script>

{#if step.error !== null}
	<p class="error" role="alert">{step.error}</p>
{/if}
{#if settings !== undefined}
	<h3 class="heading">Settings of this step</h3>
	<pre class="block">{showValue({ type: step.type, ...settings })}</pre>
{/if}
{#if step.output !== null}
	<h3 class="heading">Output</h3>
	{#if drawnBy}
		<div
			{@attach view(drawnBy, {
				run: { id: run.id, workflow: run.workflow.id, project: run.project },
				step: step.step,
				output: step.output,
			})}
		></div>
	{:else}
		<pre class="block">{showValue(step.output)}</pre>
	{/if}
{/if}
{#if step.log !== ""}
	<h3 class="heading">Log</h3>
	<pre class="block">{step.log}</pre>
{/if}

<style>
.heading {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.block {
	max-height: 20rem;
	margin: 0;
	padding: var(--spacing-3);
	overflow: auto;
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-chrome);
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	white-space: pre-wrap;
}
.error {
	margin: 0;
	color: var(--color-state-error);
	font-size: var(--text-sm);
}
</style>
