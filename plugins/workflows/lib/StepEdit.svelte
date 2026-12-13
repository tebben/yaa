<script lang="ts">
import { errorMessage } from "@yaa/contracts/errors";
import type { WorkflowStep } from "@yaa/contracts/workflow";
import { Button, TextArea } from "@yaa/ui";
import { parseStepJson } from "../step-fields.ts";

// Edit and continue: the step the run stopped at as JSON, changed for this
// run only, then run again. The workflow's file stays as it is.
let {
	step,
	onedit,
}: {
	step: WorkflowStep;
	onedit: (definition: WorkflowStep) => Promise<unknown>;
} = $props();

let open = $state(false);
let text = $state("");
let problem = $state<string>();

const start = () => {
	text = JSON.stringify(step, null, 2);
	problem = undefined;
	open = true;
};
const save = async () => {
	const parsed = parseStepJson(text);
	if ("problem" in parsed) {
		problem = parsed.problem;
		return;
	}
	await onedit(parsed.step).then(
		() => (open = false),
		(error: unknown) => (problem = errorMessage(error)),
	);
};
</script>

{#if open}
	<div class="edit">
		<span class="label"
			>This run only; the workflow's file stays as it is.</span
		>
		<TextArea bind:value={text} aria-label="The step as JSON" />
		{#if problem}
			<p class="problem">{problem}</p>
		{/if}
		<div class="buttons">
			<Button variant="primary" onclick={save}>Save and run again</Button>
			<Button onclick={() => (open = false)}>Cancel</Button>
		</div>
	</div>
{:else}
	<span><Button onclick={start}>Edit and continue</Button></span>
{/if}

<style>
.edit {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}
.label {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.problem {
	margin: 0;
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
.buttons {
	display: flex;
	gap: var(--spacing-2);
}
</style>
