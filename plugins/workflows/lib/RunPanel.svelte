<script lang="ts">
import { CircleX, Hand, Pause, Play, Workflow } from "@lucide/svelte";
import type { PanelProps } from "@yaa/plugin-api/ui";
import { Button, IconButton } from "@yaa/ui";
import { onDestroy, untrack } from "svelte";
import { runActions, runSubject } from "../runs.ts";
import AskForm from "./AskForm.svelte";
import RunActions from "./RunActions.svelte";
import RunRow from "./RunRow.svelte";
import { createRunPanel } from "./run-panel.svelte.ts";
import StageLine from "./StageLine.svelte";
import Timeline from "./Timeline.svelte";

// The worktree's workflow run: the stage line, the steps, the Ask in place,
// what can be done now, and the worktree's earlier runs.
let { panel }: PanelProps = $props();
const view = createRunPanel(untrack(() => panel));
onDestroy(view.dispose);
const can = $derived(
	new Set(view.run ? runActions(view.run).map(({ action }) => action) : []),
);
</script>

<div class="header" {@attach panel.header}>
	<span class="icon"><Workflow size={14} /></span>
	<span class="name">Run</span>
	{#if view.run}
		<span class="subject"
			>{view.run.workflow.name} · {runSubject(view.run)}</span
		>
		{@const id = view.run.id}
		{#if can.has("pause")}
			<IconButton
				icon={Pause}
				label="Pause after this step"
				onclick={() => view.feed.act(id, "pause")}
			/>
		{:else if can.has("unpause")}
			<IconButton
				icon={Pause}
				label="Don't pause after this step"
				pressed
				onclick={() => view.feed.act(id, "unpause")}
			/>
		{/if}
		{#if can.has("takeOver")}
			<IconButton
				icon={Hand}
				label="Take over"
				onclick={() => view.feed.act(id, "takeOver")}
			/>
		{/if}
		{#if can.has("cancel")}
			<IconButton
				icon={CircleX}
				label="Cancel the run"
				onclick={() => view.feed.act(id, "cancel")}
			/>
		{/if}
	{/if}
</div>

<section class="panel" aria-label="Workflow run">
	{#if view.run}
		{@const run = view.run}
		<StageLine {run} />
		<div class="scroll">
			<div
				class="now"
				class:idle={!run.waiting?.ask && runActions(run).length === 0}
			>
				{#if run.waiting?.ask}
					{#key `${run.waiting.step}-${run.steps.length}`}
						<AskForm
							ask={run.waiting.ask}
							{run}
							view={panel.workflows.view}
							onopen={undefined}
							send={(values, reply) => view.feed.answer(run, values, reply)}
						/>
					{/key}
				{/if}
				<RunActions
					{run}
					onact={(action, from) => view.feed.act(run.id, action, from)}
				/>
			</div>
			<Timeline {run} now={view.now} />
			{#if view.earlier.length > 0}
				<h2 class="heading">Earlier runs</h2>
				{#each view.earlier as earlier (earlier.id)}
					<RunRow
						run={earlier}
						project={earlier.workflow.name}
						selected={false}
						onclick={() => view.pick(earlier.id)}
					/>
				{/each}
			{/if}
		</div>
	{:else}
		<div class="empty">
			<p>No workflow has run in this worktree.</p>
			<Button onclick={view.start}><Play size={14} /> Run a workflow</Button>
		</div>
	{/if}
	{#if view.feed.problem}
		<p class="problem" role="alert">{view.feed.problem}</p>
	{/if}
</section>

<style>
.header {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	padding-left: var(--spacing-3);
}
.icon {
	display: flex;
	flex: none;
	color: var(--color-text-muted);
}
.name {
	flex: none;
	font-weight: var(--font-weight-medium);
}
.subject {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.panel {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.scroll {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
}
.now {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding: var(--spacing-3);
}
.now.idle {
	display: none;
}
.heading {
	margin: 0;
	padding: var(--spacing-3) var(--spacing-3) var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.empty {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: var(--spacing-3);
	padding: var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
.empty p {
	margin: 0;
}
.problem {
	margin: 0;
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
