<script lang="ts">
import { mergeMethod } from "@yaa/contracts/source-control";
import { type Option, Select, Switch, TextField } from "@yaa/ui";
import {
	MERGE_METHOD_LABELS,
	readChoices,
	readFields,
} from "../overview/connector-choices.ts";
import type { ProjectConnectors } from "../overview/index.ts";
import type { AgentsController } from "./agents.svelte.ts";
import ProjectRow from "./ProjectRow.svelte";
import SettingsGroup from "./SettingsGroup.svelte";

// What only a project chooses: the agent its new chats start with, where
// its issues are, how its requests are merged and against which branch,
// and whether worktrees from issues name their branch
// (docs/spec/04-connectors.md, docs/spec/05-agents-chat.md).
let {
	project,
	connectors,
	agents,
}: {
	project: string;
	connectors: ProjectConnectors;
	agents: AgentsController;
} = $props();

const config = $derived(connectors.config(project));
const choices = $derived(config && readChoices(config));
const tracker = $derived(connectors.trackerOf(project));
const fieldValues = $derived(
	tracker && config ? readFields(config, tracker) : {},
);
const defaultBranch = $derived(connectors.defaultBranch(project) ?? "");
const agentOptions = $derived<Option[]>([
	{ value: "", label: "Ask each time" },
	...agents.listed.map(({ id, title }) => ({ value: id, label: title })),
]);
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

{#if choices}
	<SettingsGroup title="Agents">
		<ProjectRow
			title="Default agent"
			description="New chat starts with it when it is ready. New chat with… still asks."
		>
			<div class="w-field">
				<Select
					label="Default agent"
					value={choices.defaultAgent ?? ""}
					options={agentOptions}
					onchange={(value) =>
						connectors.setDefaultAgent(
							project,
							value === "" ? undefined : value,
						)}
				/>
			</div>
		</ProjectRow>
	</SettingsGroup>
	<SettingsGroup title="Issues">
		<ProjectRow
			title="Issue tracker"
			description="Where the project's issues are. Its panel joins the overview."
		>
			<div class="w-field">
				<Select
					label="Issue tracker"
					value={choices.tracker ?? ""}
					options={trackers}
					onchange={(value) =>
						connectors.setTracker(project, value === "" ? null : value)}
				/>
			</div>
		</ProjectRow>
		{#if tracker}
			{#each tracker.projectFields ?? [] as field (field.key)}
				<ProjectRow title={field.label} description={field.description}>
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
				</ProjectRow>
			{/each}
		{/if}
		<ProjectRow
			title="Use issue templates"
			description="Draft with AI follows the repository's issue templates, from .github/ISSUE_TEMPLATE or .gitlab/issue_templates."
		>
			<Switch
				checked={choices.issueDrafting.templates}
				label="Use issue templates"
				onchange={(enabled) => connectors.setIssueTemplates(project, enabled)}
			/>
		</ProjectRow>
	</SettingsGroup>
	<SettingsGroup title="Requests">
		<ProjectRow
			title="Merge method"
			description="How a pull or merge request is merged."
		>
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
		</ProjectRow>
		<ProjectRow
			title="Target branch"
			description="The branch new requests are opened against."
		>
			<div class="w-field">
				<Select
					label="Target branch"
					value={choices.target ?? ""}
					options={targets}
					onchange={(value) =>
						connectors.setTarget(project, value === "" ? undefined : value)}
				/>
			</div>
		</ProjectRow>
	</SettingsGroup>
	<SettingsGroup title="Branch names">
		<ProjectRow
			title="Name branches from issues"
			description="A worktree started from an issue gets a branch name from the model under Generated text."
		>
			<Switch
				checked={choices.branchName.auto}
				label="Name branches from issues"
				onchange={(enabled) => connectors.setBranchAuto(project, enabled)}
			/>
		</ProjectRow>
	</SettingsGroup>
{:else}
	<p class="px-3 pt-3 text-text-muted">Reading the project's settings…</p>
{/if}
