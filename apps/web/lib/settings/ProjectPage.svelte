<script lang="ts">
import type { GenerateTask } from "@yaa/contracts/generate-override";
import { mergeMethod } from "@yaa/contracts/source-control";
import { type Option, Select, TextField } from "@yaa/ui";
import type { Snippet } from "svelte";
import {
	MERGE_METHOD_LABELS,
	readChoices,
	readFields,
} from "../overview/connector-choices.ts";
import type { ProjectConnectors } from "../overview/index.ts";
import type { AgentsController } from "./agents.svelte.ts";
import type { GeneratedDefault } from "./generated-defaults.ts";
import ProjectBranchNaming from "./ProjectBranchNaming.svelte";
import ProjectDefaultAgent from "./ProjectDefaultAgent.svelte";
import ProjectIssueDrafting from "./ProjectIssueDrafting.svelte";
import ProjectNotifications from "./ProjectNotifications.svelte";
import type { SettingsValues } from "./settings.svelte.ts";

// What one project chooses for itself: the agent its new chats start with,
// where its issues are, how its
// pull or merge requests are merged and against which branch, whether
// worktrees from issues auto-generate branch names, how New issue drafts
// (docs/spec/04-connectors.md), and which events notify.
let {
	project,
	connectors,
	agents,
	defaults,
	values,
}: {
	project: string;
	connectors: ProjectConnectors;
	agents: AgentsController;
	defaults: Record<GenerateTask, GeneratedDefault>;
	// The app's settings, which a project's choices stand in for.
	values: SettingsValues | undefined;
} = $props();

const config = $derived(connectors.config(project));
const choices = $derived(config && readChoices(config));
// What the chosen tracker asks of the project, and what the project has said.
const tracker = $derived(connectors.trackerOf(project));
const fields = $derived(tracker?.projectFields ?? []);
const fieldValues = $derived(
	tracker && config ? readFields(config, tracker) : {},
);
const defaultBranch = $derived(connectors.defaultBranch(project) ?? "");
const trackers = $derived<Option[]>([
	{ value: "", label: "None" },
	...connectors
		.trackers(project)
		.map(({ id, title }) => ({ value: id, label: title })),
]);
const methods = mergeMethod.options.map((value) => ({
	value,
	label: MERGE_METHOD_LABELS[value],
}));
const targets = $derived<Option[]>([
	{ value: "", label: `${defaultBranch} (default)` },
	...connectors
		.branches(project)
		.filter((branch) => branch !== defaultBranch)
		.map((branch) => ({ value: branch, label: branch })),
]);
</script>

{#snippet row(title: string, description: string, control: Snippet)}
	<div class="yaa-row flex items-center gap-3 px-3 py-2.5">
		<div class="min-w-0 flex-1">
			<p class="text-text">{title}</p>
			<p class="text-sm text-text-muted">{description}</p>
		</div>
		<div class="shrink-0" data-nav-primary>{@render control()}</div>
	</div>
{/snippet}

{#if choices}
	<ProjectDefaultAgent
		{project}
		{connectors}
		{agents}
		chosen={choices.defaultAgent}
	/>
	<section class="flex flex-col gap-2">
		<h2 class="px-3 font-medium text-text">Issues</h2>
		<div class="divide-y divide-border rounded-panel bg-menu">
			{#snippet trackerControl()}
				<div class="w-field">
					<Select
						label="Issue tracker"
						value={choices.tracker ?? ""}
						options={trackers}
						onchange={(value) =>
							connectors.setTracker(project, value === "" ? null : value)}
					/>
				</div>
			{/snippet}
			{@render row(
				"Issue tracker",
				"Where the project's issues are. Its panel joins the overview.",
				trackerControl,
			)}
			{#if tracker}
				{#each fields as field (field.key)}
					{#snippet fieldControl()}
						<div class="w-field">
							<TextField
								aria-label={field.label}
								placeholder={field.placeholder}
								value={fieldValues[field.key] ?? ""}
								onchange={(event) =>
									connectors.setField(
										project,
										tracker.id,
										field.key,
										event.currentTarget.value,
									)}
							/>
						</div>
					{/snippet}
					{@render row(field.label, field.description, fieldControl)}
				{/each}
			{/if}
			<ProjectIssueDrafting
				{project}
				{connectors}
				{agents}
				drafting={choices.issueDrafting}
				defaults={defaults.issue}
			/>
		</div>
	</section>
	<section class="flex flex-col gap-2">
		<h2 class="px-3 font-medium text-text">Requests</h2>
		<div class="divide-y divide-border rounded-panel bg-menu">
			{#snippet method()}
				<div class="w-field">
					<Select
						label="Merge method"
						value={choices.method}
						options={methods}
						onchange={(value) => {
							const chosen = mergeMethod.safeParse(value);
							if (chosen.success) connectors.setMethod(project, chosen.data);
						}}
					/>
				</div>
			{/snippet}
			{#snippet target()}
				<div class="w-field">
					<Select
						label="Target branch"
						value={choices.target ?? ""}
						options={targets}
						onchange={(value) =>
							connectors.setTarget(project, value === "" ? undefined : value)}
					/>
				</div>
			{/snippet}
			{@render row(
				"Merge method",
				"How a pull or merge request is merged.",
				method,
			)}
			{@render row(
				"Target branch",
				"The branch new requests are opened against.",
				target,
			)}
		</div>
	</section>
	<ProjectBranchNaming
		{project}
		{connectors}
		{agents}
		branchName={choices.branchName}
		defaults={defaults.branchName}
	/>
	<ProjectNotifications
		{project}
		{connectors}
		chosen={choices.notify}
		{values}
	/>
{:else}
	<p class="text-text-muted">Reading the project's settings…</p>
{/if}
