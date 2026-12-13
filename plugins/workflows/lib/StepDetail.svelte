<script lang="ts">
import type { StepRun, WorkflowRun } from "@yaa/contracts/workflow-run";
import { showValue } from "../runs.ts";

// One step as it ran: why it failed, its settings as the run's definition
// has them, its output and its log.
let { run, step }: { run: WorkflowRun; step: StepRun } = $props();
const settings = $derived(run.definition.steps[step.step]?.with);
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
	<pre class="block">{showValue(step.output)}</pre>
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
