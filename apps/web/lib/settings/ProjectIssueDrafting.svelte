<script lang="ts">
import type { IssueDrafting } from "@yaa/contracts/new-issue";
import { Switch } from "@yaa/ui";
import type { ProjectConnectors } from "../overview/index.ts";
import type { AgentsController } from "./agents.svelte.ts";
import GeneratedTextOverride from "./GeneratedTextOverride.svelte";
import type { GeneratedDefault } from "./generated-defaults.ts";

// How New issue's Draft with AI writes for the project: whether the
// repository's issue templates go with the prompt, and the model and prompt
// over Settings → Generated text (docs/spec/04-connectors.md).
let {
	project,
	connectors,
	agents,
	drafting,
	defaults,
}: {
	project: string;
	connectors: ProjectConnectors;
	agents: AgentsController;
	drafting: IssueDrafting;
	defaults: GeneratedDefault;
} = $props();
</script>

<section class="flex flex-col gap-2">
	<h2 class="px-3 font-medium text-text">Issues</h2>
	<div class="divide-y divide-border rounded-panel bg-menu">
		<div class="yaa-row flex items-center gap-3 px-3 py-2.5">
			<div class="min-w-0 flex-1">
				<p class="text-text">Use issue templates</p>
				<p class="text-sm text-text-muted">
					Draft with AI follows the repository's issue templates, from
					.github/ISSUE_TEMPLATE or .gitlab/issue_templates.
				</p>
			</div>
			<div class="shrink-0" data-nav-primary>
				<Switch
					checked={drafting.templates}
					label="Use issue templates"
					onchange={(enabled) => connectors.setIssueTemplates(project, enabled)}
				/>
			</div>
		</div>
		<GeneratedTextOverride
			{project}
			{connectors}
			{agents}
			task="issue"
			name="Issue"
			override={drafting}
			{defaults}
			modelHelp="Agent model for Draft with AI. Leave unset to use Generated text."
			promptHelp="Instructions for drafting an issue from what you typed. Leave empty to use Generated text."
		/>
	</div>
</section>
