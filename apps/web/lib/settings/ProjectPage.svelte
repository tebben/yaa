<script lang="ts">
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { mergeMethod } from "@yaa/contracts/source-control";
import { Button, Icon, type Option, Select, Switch } from "@yaa/ui";
import {
	MERGE_METHOD_LABELS,
	readChoices,
} from "../overview/connector-choices.ts";
import type { ProjectConnectors } from "../overview/index.ts";
import type { AgentsController } from "./agents.svelte.ts";
import type { ConnectorsController } from "./connectors.svelte.ts";
import type { ContextLists } from "./context-lists.svelte.ts";
import ProjectRow from "./ProjectRow.svelte";
import SettingsGroup from "./SettingsGroup.svelte";
import TrackerSetup from "./TrackerSetup.svelte";

// What only a project chooses: the agent its new chats start with, where
// its issues are, how its requests are merged and against which branch,
// and whether worktrees from issues name their branch
// (docs/spec/04-connectors.md, docs/spec/05-agents-chat.md).
let {
	project,
	connectors,
	accounts,
	agents,
	context,
	oneditcontext,
}: {
	project: string;
	connectors: ProjectConnectors;
	accounts: ConnectorsController;
	agents: AgentsController;
	// The project's MCP servers and skills, and opening their page.
	context: ContextLists;
	oneditcontext: () => void;
} = $props();

const contextSummary = $derived(
	context.lists
		?.map(
			({ kind, on, rows }) =>
				`${on} of ${rows.length} ${kind === "mcpServers" ? "servers" : "skills"} on`,
		)
		.join(" · "),
);

const config = $derived(connectors.config(project));
const choices = $derived(config && readChoices(config));
const defaultBranch = $derived(connectors.defaultBranch(project) ?? "");
const agentOptions = $derived<Option[]>([
	{ value: "", label: "Ask each time" },
	...agents.listed.map(({ id, title }) => ({ value: id, label: title })),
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
	<SettingsGroup title="Issues">
		<TrackerSetup {project} {connectors} {accounts} />
		<ProjectRow
			title="Use issue templates"
			description="Use the repository's issue templates when drafting issues."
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
	<SettingsGroup title="Agents">
		<ProjectRow
			title="Default agent"
			description="The agent a new chat starts with."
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
		<ProjectRow
			title="MCP servers and skills"
			description={contextSummary ?? "Reading…"}
			reveal="mcp-skills"
		>
			<Button onclick={oneditcontext}>
				Edit
				<Icon icon={ChevronRight} class="size-3.5" />
			</Button>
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
