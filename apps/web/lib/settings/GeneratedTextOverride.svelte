<script lang="ts">
import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
import type {
	GenerateOverride,
	GenerateTask,
} from "@yaa/contracts/generate-override";
import { modelChoice } from "@yaa/contracts/settings";
import { IconButton, TextArea } from "@yaa/ui";
import type { ProjectConnectors } from "../overview/index.ts";
import type { AgentsController } from "./agents.svelte.ts";
import type { GeneratedDefault } from "./generated-defaults.ts";
import ModelControl from "./ModelControl.svelte";

// A project's model and prompt for one generated text, over the ones in
// Settings → Generated text, each with a way back to them.
let {
	project,
	connectors,
	agents,
	task,
	name,
	override,
	defaults,
	modelHelp,
	promptHelp,
	disabled = false,
}: {
	project: string;
	connectors: ProjectConnectors;
	agents: AgentsController;
	task: GenerateTask;
	// What the text is, as it starts a label: "Branch name".
	name: string;
	override: GenerateOverride;
	defaults: GeneratedDefault;
	modelHelp: string;
	promptHelp: string;
	disabled?: boolean;
} = $props();

const modelPlaceholder = $derived(
	defaults.model === null
		? "Default (none in Generated text)"
		: `Default (${defaults.model.model})`,
);
</script>

<div
	class={[
		"yaa-row flex items-center gap-3 px-3 py-2.5",
		disabled && "text-text-muted",
	]}
>
	<div class="flex min-w-0 flex-1 items-center gap-3">
		<div class="min-w-0 flex-1">
			<p class={disabled ? "text-text-muted" : "text-text"}>Model</p>
			<p class="text-sm text-text-muted">{modelHelp}</p>
		</div>
		<span class={["shrink-0", override.model === undefined && "invisible"]}>
			<IconButton
				icon={RotateCcw}
				label="Use default model"
				onclick={() => connectors.setModel(project, task, null)}
			/>
		</span>
	</div>
	<div class="shrink-0" data-nav-primary>
		<ModelControl
			{agents}
			value={override.model ?? null}
			label={`${name} model`}
			placeholder={modelPlaceholder}
			{disabled}
			onchange={(next) => {
				const parsed = modelChoice.safeParse(next);
				connectors.setModel(project, task, parsed.success ? parsed.data : null);
			}}
		/>
	</div>
</div>
<div
	class={[
		"yaa-row flex flex-col gap-3 px-3 py-2.5",
		disabled && "text-text-muted",
	]}
>
	<div class="flex min-w-0 flex-1 items-center gap-3">
		<div class="min-w-0 flex-1">
			<p class={disabled ? "text-text-muted" : "text-text"}>Prompt</p>
			<p class="text-sm text-text-muted">{promptHelp}</p>
		</div>
		<span class={["shrink-0", override.prompt === undefined && "invisible"]}>
			<IconButton
				icon={RotateCcw}
				label="Use default prompt"
				onclick={() => connectors.setPrompt(project, task, "")}
			/>
		</span>
	</div>
	<TextArea
		value={override.prompt ?? ""}
		placeholder={defaults.prompt}
		aria-label={`${name} prompt`}
		{disabled}
		onchange={(event) =>
			connectors.setPrompt(project, task, event.currentTarget.value)}
	/>
</div>
