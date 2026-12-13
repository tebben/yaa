<script lang="ts">
import type { RunAction, WorkflowRun } from "@yaa/contracts/workflow-run";
import { Segmented } from "@yaa/ui";
import { runStateLabel, runSubject, runTone, span } from "../runs.ts";
import AskForm from "./AskForm.svelte";
import RunActions from "./RunActions.svelte";
import RunGraph from "./RunGraph.svelte";
import RunOrigin from "./RunOrigin.svelte";
import StateGlyph from "./StateGlyph.svelte";
import StepDetail from "./StepDetail.svelte";
import Timeline from "./Timeline.svelte";

// A run on its own page: its header with state, then the timeline (or the
// graph) beside what the selected step needs: the Ask, the run's actions,
// and the step's settings, output and log.
let {
	run,
	now,
	onopen,
	onact,
	onanswer,
	onrun,
}: {
	run: WorkflowRun;
	now: number;
	onopen: () => void;
	// Opens another run: the one that started this, or the one it waits for.
	onrun?: ((run: string) => void) | undefined;
	onact: (action: RunAction, from?: string) => void;
	onanswer: (
		values: Record<string, string>,
		reply?: { approved: boolean; note?: string },
	) => Promise<unknown>;
} = $props();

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
				<p class="meta">
					<RunOrigin {run} {onrun} />
					· {new Date(run.startedAt).toLocaleString()} ·
					{span((run.endedAt ?? now) - run.startedAt)}
					{#if run.change}
						· <a href={run.change.url}>#{run.change.number}</a>
					{/if}
					{#if run.definitionChanged}
						· the workflow's file changed since, this run keeps its own
					{/if}
				</p>
			</div>
			<div class="detail">
				{#if run.waiting?.ask}
					{#key `${run.waiting.step}-${run.steps.length}`}
						<AskForm ask={run.waiting.ask} send={onanswer} />
					{/key}
				{/if}
				<RunActions {run} {onopen} {onact} />
				{#if step}
					<StepDetail {run} {step} />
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
.meta {
	margin: 0;
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.meta a {
	color: var(--color-accent);
}
</style>
