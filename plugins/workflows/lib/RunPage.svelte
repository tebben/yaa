<script lang="ts">
import type { WorkflowCatalog } from "@yaa/contracts/workflow";
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import type { ViewWorkflows } from "@yaa/plugin-api/ui";
import { Segmented } from "@yaa/ui";
import { editableStep, runStateLabel, runSubject, runTone } from "../runs.ts";
import AskForm from "./AskForm.svelte";
import RunActions from "./RunActions.svelte";
import RunGraph from "./RunGraph.svelte";
import RunMeta from "./RunMeta.svelte";
import type { RunHandlers } from "./run-handlers.ts";
import StateGlyph from "./StateGlyph.svelte";
import StepDetail from "./StepDetail.svelte";
import StepEdit from "./StepEdit.svelte";
import Timeline from "./Timeline.svelte";

// A run on its own page: its header with state, then the timeline (or the
// graph) beside what the selected step needs: the Ask, the run's actions,
// and the step's settings, output and log.
let {
	run,
	now,
	catalog,
	view,
	handlers,
}: {
	run: WorkflowRun;
	now: number;
	catalog: WorkflowCatalog;
	// Draws a plugin's view of a step's output.
	view: ViewWorkflows["view"];
	handlers: RunHandlers;
} = $props();
const { onopen, onrun, onact, onanswer, onedit, readUsage } =
	$derived(handlers);

const editing = $derived(editableStep(run));

let tab = $state("timeline");
let picked = $state<number>();
// The step picked, else the last one.
const selected = $derived(picked ?? run.steps.length - 1);
const step = $derived(run.steps[selected]);
const tabs = [
	{ value: "timeline", label: "Timeline" },
	{ value: "graph", label: "Graph" },
];
</script>

<section class="run" aria-label="Run">
	<header class="head">
		<h1 class="title">{run.workflow.name} · {runSubject(run)}</h1>
		<span class="state">
			<StateGlyph tone={runTone(run)} size={12} />
			{runStateLabel(run)}
		</span>
		<span class="tabs">
			<Segmented
				value={tab}
				options={tabs}
				label="Show"
				onchange={(next) => (tab = next)}
			/>
		</span>
	</header>
	{#if tab === "graph"}
		<div class="graph"><RunGraph {run} /></div>
	{:else}
		<div class="body">
			<div class="steps">
				<Timeline
					{run}
					{now}
					{selected}
					onselect={(index) => (picked = index)}
				/>
				<RunMeta {run} {now} {onrun} {readUsage} />
			</div>
			<div class="detail">
				{#if run.waiting?.ask}
					{#key `${run.waiting.step}-${run.steps.length}`}
						<AskForm
							ask={run.waiting.ask}
							{run}
							{view}
							{onopen}
							send={onanswer}
						/>
					{/key}
				{/if}
				<RunActions {run} {onopen} {onact} />
				{#if editing}
					{#key `${run.current}-${run.steps.length}`}
						<StepEdit step={editing} {onedit} />
					{/key}
				{/if}
				{#if step}
					<StepDetail {run} {step} {catalog} {view} />
				{/if}
			</div>
		</div>
	{/if}
</section>

<style>
.run {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.head {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2_5);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2) 0 var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}
.title {
	min-width: 0;
	margin: 0;
	overflow: hidden;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.state {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.tabs {
	margin-left: auto;
}
.body {
	display: grid;
	flex: 1;
	grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	min-height: 0;
}
.steps,
.detail,
.graph {
	min-height: 0;
	overflow-y: auto;
}
.steps {
	border-right: 1px solid var(--color-border);
}
.detail {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding: var(--spacing-3);
}
.graph {
	flex: 1;
	padding: var(--spacing-4);
	overflow: auto;
}
</style>
