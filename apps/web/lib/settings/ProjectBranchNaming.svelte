<script lang="ts">
import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
import { type ModelChoice, modelChoice } from "@yaa/contracts/settings";
import type { ProjectBranchNaming } from "@yaa/contracts/worktree-name";
import { IconButton, Switch, TextArea } from "@yaa/ui";
import type { ProjectConnectors } from "../overview/index.ts";
import type { AgentsController } from "./agents.svelte.ts";
import ModelControl from "./ModelControl.svelte";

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

const modelPlaceholder = $derived(
	globalModel === null
		? "Default (none in Generated text)"
		: `Default (${globalModel.model})`,
);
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
		<div
			class={[
				"yaa-row flex items-center gap-3 px-3 py-2.5",
				!branchName.auto && "text-text-muted",
			]}
		>
			<div class="flex min-w-0 flex-1 items-center gap-3">
				<div class="min-w-0 flex-1">
					<p class={branchName.auto ? "text-text" : "text-text-muted"}>Model</p>
					<p class="text-sm text-text-muted">
						Agent model for branch names. Leave unset to use Generated text.
					</p>
				</div>
				<span
					class={["shrink-0", branchName.model === undefined && "invisible"]}
				>
					<IconButton
						icon={RotateCcw}
						label="Use default model"
						onclick={() => connectors.setBranchModel(project, null)}
					/>
				</span>
			</div>
			<div class="shrink-0" data-nav-primary>
				<ModelControl
					{agents}
					value={branchName.model ?? null}
					label="Branch name model"
					placeholder={modelPlaceholder}
					disabled={!branchName.auto}
					onchange={(next) => {
						const parsed = modelChoice.safeParse(next);
						connectors.setBranchModel(
							project,
							parsed.success ? parsed.data : null,
						);
					}}
				/>
			</div>
		</div>
		<div
			class={[
				"yaa-row flex flex-col gap-3 px-3 py-2.5",
				!branchName.auto && "text-text-muted",
			]}
		>
			<div class="flex min-w-0 flex-1 items-center gap-3">
				<div class="min-w-0 flex-1">
					<p class={branchName.auto ? "text-text" : "text-text-muted"}>
						Prompt
					</p>
					<p class="text-sm text-text-muted">
						Instructions for naming a branch from an issue. Leave empty to use
						Generated text.
					</p>
				</div>
				<span
					class={["shrink-0", branchName.prompt === undefined && "invisible"]}
				>
					<IconButton
						icon={RotateCcw}
						label="Use default prompt"
						onclick={() => connectors.setBranchPrompt(project, "")}
					/>
				</span>
			</div>
			<TextArea
				value={branchName.prompt ?? ""}
				placeholder={globalPrompt}
				aria-label="Branch name prompt"
				disabled={!branchName.auto}
				onchange={(event) =>
					connectors.setBranchPrompt(project, event.currentTarget.value)}
			/>
		</div>
	</div>
</section>
