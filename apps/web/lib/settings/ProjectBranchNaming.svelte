<script lang="ts">
import type { ModelChoice } from "@yaa/contracts/settings";
import type { ProjectBranchNaming } from "@yaa/contracts/worktree-name";
import { Switch } from "@yaa/ui";
import type { ProjectConnectors } from "../overview/index.ts";
import type { AgentsController } from "./agents.svelte.ts";
import GeneratedTextOverride from "./GeneratedTextOverride.svelte";

// Per-project automatic branch naming from issue tracker tickets, with
// optional model and prompt overrides over Settings → Generated text.
let {
	project,
	connectors,
	agents,
	branchName,
	globalModel,
	globalPrompt,
}: {
	project: string;
	connectors: ProjectConnectors;
	agents: AgentsController;
	branchName: ProjectBranchNaming;
	globalModel: ModelChoice | null;
	globalPrompt: string;
} = $props();
</script>

<section class="flex flex-col gap-2">
	<h2 class="px-3 font-medium text-text">Branch names</h2>
	<div class="divide-y divide-border rounded-panel bg-menu">
		<div class="yaa-row flex items-center gap-3 px-3 py-2.5">
			<div class="min-w-0 flex-1">
				<p class="text-text">Auto-generate from issues</p>
				<p class="text-sm text-text-muted">
					Generate a branch name automatically when starting a worktree from an
					issue.
				</p>
			</div>
			<div class="shrink-0" data-nav-primary>
				<Switch
					checked={branchName.auto}
					label="Auto-generate from issues"
					onchange={(enabled) => connectors.setBranchAuto(project, enabled)}
				/>
			</div>
		</div>
		<GeneratedTextOverride
			{project}
			{connectors}
			{agents}
			task="branchName"
			name="Branch name"
			override={branchName}
			{globalModel}
			{globalPrompt}
			modelHelp="Agent model for branch names. Leave unset to use Generated text."
			promptHelp="Instructions for naming a branch from an issue. Leave empty to use Generated text."
			disabled={!branchName.auto}
		/>
	</div>
</section>
