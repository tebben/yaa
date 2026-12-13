<script lang="ts">
import type { BotInput } from "@yaa/contracts/bots";
import { Button, Select, TextArea, TextField } from "@yaa/ui";
import { botWorkflows } from "../bots.ts";
import type { WorkflowsSection } from "./section.svelte.ts";

// Who the bot is and how it answers: its name, project, model, workflow and
// instructions.
let { section, draft }: { section: WorkflowsSection; draft: BotInput } =
	$props();
const bots = $derived(section.bots);
const workflows = $derived(botWorkflows(section.feed.workflows, draft.project));
const modelKey = (provider: string, model: string) => `${provider}\n${model}`;
const models = $derived(
	(bots.models ?? []).map(({ provider, model, label }) => ({
		value: modelKey(provider, model),
		label,
	})),
);
const workflowKey = (scope: string, id: string) => `${scope}:${id}`;
</script>

<div class="field">
	<span class="label">Name</span>
	<TextField
		aria-label="Name"
		value={draft.name}
		placeholder="Deploy helper"
		oninput={(event) => bots.change({ name: event.currentTarget.value })}
	/>
</div>
<div class="field">
	<span class="label">Project</span>
	<Select
		label="Project"
		value={draft.project}
		options={section.projects.map(({ id, name }) => ({
			value: id,
			label: name,
		}))}
		onchange={(project) =>
			bots.change({ project, workflow: { scope: "project", id: "" } })}
	/>
</div>
<div class="field">
	<span class="label">Model</span>
	{#if bots.models === undefined}
		<span class="note">Checking your agents…</span>
	{:else if models.length === 0}
		<span class="note"
			>No agent is connected; connect one under Settings, Agents.</span
		>
	{:else}
		<Select
			label="Model"
			value={modelKey(draft.model.provider, draft.model.model)}
			options={models}
			placeholder="Pick a model"
			onchange={(picked) => {
				const [provider = "", model = ""] = picked.split("\n");
				bots.change({ model: { provider, model } });
			}}
		/>
	{/if}
</div>
<div class="field">
	<span class="label">Workflow</span>
	{#if workflows.length === 0}
		<span class="note">The project has no workflow that answers messages.</span>
		<Button onclick={() => void section.addBotWorkflow(draft.project)}>
			Add Answer as a bot
		</Button>
	{:else}
		<Select
			label="Workflow"
			value={workflowKey(draft.workflow.scope, draft.workflow.id)}
			options={workflows.map(({ scope, id, name }) => ({
				value: workflowKey(scope, id),
				label: scope === "app" ? `${name} (app)` : name,
			}))}
			placeholder="Pick its workflow"
			onchange={(picked) => {
				const [scope, id = ""] = picked.split(/:(.*)/s);
				bots.change({
					workflow: { scope: scope === "app" ? "app" : "project", id },
				});
			}}
		/>
	{/if}
</div>
<div class="field">
	<span class="label">Instructions</span>
	<TextArea
		aria-label="Instructions"
		value={draft.instructions}
		placeholder="Who it is and how it answers, such as: Answer questions about deploys in two or three sentences."
		oninput={(event) =>
			bots.change({ instructions: event.currentTarget.value })}
	/>
</div>

<style>
.field {
	display: flex;
	flex-direction: column;
	align-items: stretch;
	gap: var(--spacing-1);
}
.field :global(button) {
	align-self: flex-start;
}
.label {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
