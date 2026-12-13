<script lang="ts">
import type { WorkflowEntry } from "@yaa/contracts/workflow-run";
import { Button } from "@yaa/ui";
import { describeTrigger } from "../triggers.ts";
import ArmRow from "./ArmRow.svelte";
import RunRow from "./RunRow.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";

// A workflow: its file, what it asks for as it starts, its stages, its
// triggers and where they are armed, the problems that keep it from
// running, Keep draft for an agent's draft, and its runs.
let {
	section,
	workflow,
}: { section: WorkflowsSection; workflow: WorkflowEntry } = $props();
const triggers = $derived(workflow.definition?.triggers ?? []);
const armings = $derived(section.triggers.of(workflow));
const runs = $derived(
	section.feed.runs.filter(
		(run) =>
			run.workflow.id === workflow.id &&
			run.workflow.scope === workflow.scope &&
			(workflow.project === null || run.project === workflow.project),
	),
);
</script>

<section class="workflow" aria-label={workflow.name}>
	<header class="head">
		<h1 class="title">{workflow.name}</h1>
		<span class="file">{workflow.file}</span>
		<span class="actions">
			{#if workflow.draft}
				<Button onclick={() => section.feed.keepDraft(workflow)}
					>Keep draft</Button
				>
			{/if}
			{#if workflow.project !== null && workflow.errors.length === 0}
				<Button
					variant="primary"
					onclick={() => workflow.project && section.start(workflow.project)}
					>Run</Button
				>
			{/if}
		</span>
	</header>
	<div class="body">
		{#if workflow.description !== ""}
			<p class="text">{workflow.description}</p>
		{/if}
		{#if workflow.draft}
			<p class="note">
				An agent drafted this workflow. It runs once you keep it.
			</p>
		{/if}
		{#if workflow.errors.length > 0}
			<h2 class="heading">Problems</h2>
			<ul class="problems">
				{#each workflow.errors as error, index (index)}
					<li>
						{#if error.step !== null}
							<span class="step">{error.step}</span>
						{/if}
						{error.message}
					</li>
				{/each}
			</ul>
		{/if}
		<h2 class="heading">Inputs</h2>
		<ul class="facts">
			{#each Object.entries(workflow.inputs) as [name, input] (name)}
				<li><span class="step">{name}</span> {input.title} ({input.type})</li>
			{:else}
				<li>None</li>
			{/each}
		</ul>
		{#if workflow.stages.length > 0}
			<h2 class="heading">Stages</h2>
			<p class="text">
				{workflow.stages.map(({ title }) => title).join(" → ")}
			</p>
		{/if}
		{#if triggers.length > 0}
			<h2 class="heading">Triggers</h2>
			<ul class="facts">
				{#each triggers as trigger, index (index)}
					<li>{describeTrigger(trigger)}</li>
				{/each}
			</ul>
			<div class="armings">
				{#each armings as entry (entry.project)}
					<ArmRow
						{entry}
						label={section.projectName(entry.project)}
						onarm={(armed, push) => section.triggers.arm(entry, armed, push)}
					/>
				{/each}
			</div>
		{/if}
		<h2 class="heading">Runs</h2>
		<div class="runs">
			{#each runs as run (run.id)}
				<RunRow
					{run}
					project={section.projectName(run.project)}
					selected={false}
					onclick={() => section.openRun(run.id)}
				/>
			{:else}
				<p class="text muted">No runs yet.</p>
			{/each}
		</div>
	</div>
</section>

<style>
.workflow {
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
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
	white-space: nowrap;
}
.file {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.actions {
	display: flex;
	gap: var(--spacing-1);
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-2);
	width: var(--spacing-settings-page);
	max-width: 100%;
	min-height: 0;
	margin: 0 auto;
	padding: var(--spacing-4);
	overflow-y: auto;
}
.heading {
	margin: var(--spacing-2) 0 0;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.text,
.facts,
.problems {
	margin: 0;
	padding: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	list-style: none;
}
.problems {
	color: var(--color-state-error);
}
.armings {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
}
.muted {
	color: var(--color-text-muted);
}
.note {
	margin: 0;
	color: var(--color-state-attention);
	font-size: var(--text-sm);
}
.step {
	margin-right: var(--spacing-1);
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
</style>
