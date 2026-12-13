<script lang="ts">
import type { WorkflowDefinition, WorkflowStep } from "@yaa/contracts/workflow";
import { Select } from "@yaa/ui";
import { portsOf } from "../editing.ts";
import type { Editor } from "./editor.svelte.ts";

// Where each of the step's ports leads, picked from the other steps.
let {
	editor,
	id,
	step,
	definition,
}: {
	editor: Editor;
	id: string;
	step: WorkflowStep;
	definition: WorkflowDefinition;
} = $props();
const targets = $derived([
	{ value: "", label: "Nowhere: the chain ends" },
	...Object.keys(definition.steps)
		.filter((other) => other !== id)
		.map((other) => ({ value: other, label: other })),
]);
</script>

<h3 class="label">Leads to</h3>
{#each portsOf(step) as { port, target } (port)}
	<div class="port">
		<span class="name">{port}</span>
		<Select
			label="Where {port} leads"
			value={target ?? ""}
			options={targets}
			onchange={(value) => editor.connect({ step: id, port }, value)}
		/>
	</div>
{/each}

<style>
.label {
	margin: 0;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-weight: normal;
}
.port {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
.name {
	width: var(--spacing-short-field);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
</style>
