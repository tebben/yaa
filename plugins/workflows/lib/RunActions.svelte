<script lang="ts">
import type { RunAction, WorkflowRun } from "@yaa/contracts/workflow-run";
import { Button, Select } from "@yaa/ui";
import { runActions } from "../runs.ts";

// The buttons that steer a run, the main one in the accent colour, with
// Open worktree first. Resume goes on at the step picked, the next one
// unless the user picks another.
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
const steps = $derived([
	{ value: "", label: "The next step" },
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
	{#each actions as { action, label } (action)}
		{#if action === "resume"}
			<span class="resume">
				<Select
					value={from}
					options={steps}
					label="Resume at"
					onchange={(next) => (from = next)}
				/>
			</span>
		{/if}
		<Button
			variant={action === "retry" || action === "resume"
				? "primary"
				: "default"}
			onclick={() =>
				onact(action, action === "resume" && from !== "" ? from : undefined)}
			>{label}</Button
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
