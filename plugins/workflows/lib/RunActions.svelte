<script lang="ts">
import type { RunAction, WorkflowRun } from "@yaa/contracts/workflow-run";
import { Button, Select } from "@yaa/ui";
import { runActions } from "../runs.ts";

// The buttons that steer a run, the main one in the accent colour, with
// Open worktree first. Resume and Retry go on at the step picked: the next
// one or the same one, unless the user picks another.
let {
	run,
	onopen,
	onact,
}: {
	run: WorkflowRun;
	onopen?: (() => void) | undefined;
	onact: (action: RunAction, from?: string) => void;
} = $props();

const actions = $derived(runActions(run));
let from = $state("");
// Resume goes on at the next step, Retry runs this one again.
const picks = $derived(
	actions.some(({ action }) => action === "resume" || action === "retry"),
);
const resumes = $derived(actions.some(({ action }) => action === "resume"));
const steps = $derived([
	{ value: "", label: resumes ? "The next step" : "This step" },
	...Object.entries(run.definition.steps).map(([id, step]) => ({
		value: id,
		label: step.title ?? id,
	})),
]);
</script>

<div class="actions">
	{#if onopen && run.worktree !== null}
		<Button onclick={onopen}>Open worktree</Button>
	{/if}
	{#if picks}
		<span class="resume">
			<Select
				value={from}
				options={steps}
				label="Go on at"
				onchange={(next) => (from = next)}
			/>
		</span>
	{/if}
	{#each actions as { action, label } (action)}
		{@const picked = (action === "resume" || action === "retry") && from !== ""}
		<Button
			variant={action === "retry" || action === "resume"
				? "primary"
				: "default"}
			onclick={() => onact(action, picked ? from : undefined)}
			>{picked && action === "retry" ? "Retry from there" : label}</Button
		>
	{/each}
</div>

<style>
.actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
}
.resume {
	min-width: 10rem;
}
</style>
