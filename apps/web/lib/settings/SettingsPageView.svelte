<script lang="ts">
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import { Icon } from "@yaa/ui";
import AgentsPage from "./AgentsPage.svelte";
import BackgroundPage from "./BackgroundPage.svelte";
import ConnectorsPage from "./ConnectorsPage.svelte";
import McpSkillsPage from "./McpSkillsPage.svelte";
import ProjectPage from "./ProjectPage.svelte";
import SettingRow from "./SettingRow.svelte";
import SettingsGroup from "./SettingsGroup.svelte";
import type { SettingsController } from "./settings.svelte.ts";
import type { SettingsPage } from "./settings-pages.ts";

// One page of the settings panel: its groups of settings, then the app's
// own view it has; while searching, its title over what matched.
let {
	settings,
	page,
	search,
}: { settings: SettingsController; page: SettingsPage; search: boolean } =
	$props();
</script>

{#if settings.scopeProblems.length > 0 && !search}
	<div class="mx-3 mt-3 rounded-panel bg-menu p-3 text-sm text-text-soft">
		<p class="flex items-center gap-2 text-state-attention">
			<Icon icon={TriangleAlert} class="size-3.5" />
			The file has problems. Where it does, the layer below applies.
		</p>
		<ul class="mt-1.5 flex flex-col gap-0.5">
			{#each settings.scopeProblems as problem, index (index)}
				<li>
					{#if problem.path.length > 0}
						<span class="font-mono">{problem.path.join(".")}</span>:
					{/if}
					{problem.message}
				</li>
			{/each}
		</ul>
	</div>
{/if}
{#each page.groups as group (group.title)}
	<SettingsGroup
		title={search ? `${page.title} · ${group.title}` : group.title}
	>
		{#each group.settings as setting (setting.key)}
			<SettingRow {settings} {setting} />
		{/each}
	</SettingsGroup>
{/each}
{#if !search}
	{#if page.view === "agents"}
		<AgentsPage agents={settings.agents} servers={settings.servers} />
	{:else if page.view === "mcp-skills"}
		<McpSkillsPage {settings} />
	{/if}
	<div class="flex flex-col gap-4 px-3 pt-3 empty:hidden">
		{#if page.view === "connectors"}
			<ConnectorsPage
				connectors={settings.connectors}
				usedBy={settings.trackedBy}
				onopen={(project) => settings.show(`project:${project}`, "tracker")}
			/>
		{:else if page.view === "background"}
			<BackgroundPage
				background={settings.background}
				keepsRunning={settings.keepsRunning}
			/>
		{/if}
	</div>
	{#if page.project !== undefined}
		<ProjectPage
			project={page.project}
			connectors={settings.projectConnectors}
			accounts={settings.connectors}
			agents={settings.agents}
			context={settings.context}
			oneditcontext={() => {
				settings.show("mcp-skills");
				settings.scope = "project";
			}}
		/>
	{/if}
{/if}
