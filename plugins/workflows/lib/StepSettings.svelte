<script lang="ts">
import { Trash2 } from "@lucide/svelte";
import type { WorkflowDefinition, WorkflowStep } from "@yaa/contracts/workflow";
import { IconButton, Select, TextField } from "@yaa/ui";
import { settingOf, settingsFields, withSetting } from "../step-fields.ts";
import { stepKind } from "../step-kinds.ts";
import type { Editor } from "./editor.svelte.ts";
import SettingField from "./SettingField.svelte";
import StepPorts from "./StepPorts.svelte";

// The selected step's settings: its id, title and stage, its type's
// settings read from the schema, where each port leads, and its problems.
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
const kind = $derived(stepKind(step, editor.catalog));
const fields = $derived(settingsFields(definition, step, editor.catalog));
let first = $state<HTMLElement>();
$effect(() => {
	editor.onFocusSettings(() =>
		first?.querySelector<HTMLElement>("input, textarea")?.focus(),
	);
	return () => editor.onFocusSettings(null);
});
</script>

<section class="settings" aria-label="Step settings">
	<header class="head">
		<kind.icon size={16} />
		<span class="kind">{kind.label}</span>
		<IconButton
			icon={Trash2}
			label="Delete the step"
			shortcut={["D"]}
			onclick={() => editor.commands["workflows.editor.delete"]()}
		/>
	</header>
	<div class="field" bind:this={first}>
		<label class="label" for="step-id">step id</label>
		<TextField
			id="step-id"
			value={id}
			onchange={(event) => editor.rename(id, event.currentTarget.value)}
		/>
	</div>
	<div class="field">
		<label class="label" for="step-title">step title</label>
		<TextField
			id="step-title"
			value={step.title ?? ""}
			placeholder={kind.label}
			onchange={(event) =>
				editor.updateStep(id, (one) =>
					editor.withField(one, "title", event.currentTarget.value),
				)}
		/>
	</div>
	{#if definition.stages.length > 0}
		<div class="field">
			<span class="label">stage</span>
			<Select
				label="Stage"
				value={step.stage ?? ""}
				options={[
					{ value: "", label: "None" },
					...definition.stages.map(({ id: stage, title }) => ({
						value: stage,
						label: title,
					})),
				]}
				onchange={(value) =>
					editor.updateStep(id, (one) => editor.withField(one, "stage", value))}
			/>
		</div>
	{/if}
	<h3 class="label">Settings</h3>
	{#each fields as field (field.key)}
		<SettingField
			{field}
			value={settingOf(step, field.key)}
			onchange={(value) =>
				editor.updateStep(id, (one) =>
					withSetting(one, field, value, editor.catalog),
				)}
		/>
	{/each}
	<StepPorts {editor} {id} {step} {definition} />
	{#each editor.problemsOf(id) as problem, index (index)}
		<p class="problem">{problem.message}</p>
	{/each}
</section>

<style>
.settings {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	min-height: 0;
	padding: var(--spacing-3);
	overflow-y: auto;
}
.head {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
.kind {
	flex: 1;
	font-weight: var(--font-weight-medium);
}
.field {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}
.label {
	margin: 0;
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-weight: normal;
}
.problem {
	margin: 0;
	color: var(--color-state-error);
	font-size: var(--text-sm);
}
</style>
