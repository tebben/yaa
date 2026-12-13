<script lang="ts">
import type { WorkflowDefinition } from "@yaa/contracts/workflow";
import type { WorkflowEntry } from "@yaa/contracts/workflow-run";
import { Switch } from "@yaa/ui";
import { describeTrigger } from "../triggers.ts";
import ArmRow from "./ArmRow.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";

// The workflow as a whole, beside the canvas while no step is selected:
// what it is for, what it asks for as it starts, its stages, its triggers
// and where they are armed, and the problems no one step has.
let {
	section,
	workflow,
	definition,
	problems,
}: {
	section: WorkflowsSection;
	workflow: WorkflowEntry;
	definition: WorkflowDefinition | null;
	problems: readonly { step: string | null; message: string }[];
} = $props();
const armings = $derived(section.triggers.of(workflow));
</script>

<section class="details" aria-label="The workflow">
	{#if workflow.description !== ""}
		<p class="text">{workflow.description}</p>
	{/if}
	{#if workflow.draft}
		<p class="note">
			An agent drafted this workflow. It runs once you keep it.
		</p>
	{/if}
	{#if problems.length > 0}
		<h2 class="heading">Problems</h2>
		<ul class="problems">
			{#each problems as problem, index (index)}
				<li>
					{#if problem.step !== null}
						<span class="step">{problem.step}</span>
					{/if}
					{problem.message}
				</li>
			{/each}
		</ul>
	{/if}
	<h2 class="heading">Inputs</h2>
	<ul class="facts">
		{#each Object.entries(definition?.inputs ?? {}) as [name, input] (name)}
			<li><span class="step">{name}</span> {input.title} ({input.type})</li>
		{:else}
			<li>None</li>
		{/each}
	</ul>
	{#if (definition?.stages.length ?? 0) > 0}
		<h2 class="heading">Stages</h2>
		<p class="text">
			{definition?.stages.map(({ title }) => title).join(" → ")}
		</p>
	{/if}
	{#if (definition?.triggers.length ?? 0) > 0}
		<h2 class="heading">Triggers</h2>
		<ul class="facts">
			{#each definition?.triggers ?? [] as trigger, index (index)}
				<li>{describeTrigger(trigger, section.feed.catalog)}</li>
			{/each}
		</ul>
		{#each armings as entry (entry.project)}
			<ArmRow
				{entry}
				label={section.projectName(entry.project)}
				onarm={(armed, push) => section.triggers.arm(entry, armed, push)}
			/>
		{/each}
	{/if}
	{#if workflow.scope === "app" && section.projects.length > 0}
		<h2 class="heading">On in projects</h2>
		{#each section.projects as project (project.id)}
			<div class="on">
				<span>{project.name}</span>
				<Switch
					label="On in {project.name}"
					checked={!workflow.offIn.includes(project.id)}
					onchange={(on) => section.setOff(workflow, project.id, !on)}
				/>
			</div>
		{/each}
	{/if}
	<p class="hint">Inputs, stages and triggers are edited in the JSON tab.</p>
</section>

<style>
.details {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	min-height: 0;
	padding: var(--spacing-3);
	overflow-y: auto;
}
.on {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	color: var(--color-text);
	font-size: var(--text-sm);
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
.note {
	margin: 0;
	color: var(--color-state-attention);
	font-size: var(--text-sm);
}
.hint {
	margin: var(--spacing-2) 0 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.step {
	margin-right: var(--spacing-1);
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
</style>
