<script lang="ts">
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import CircleAlert from "@lucide/svelte/icons/circle-alert";
import CircleCheck from "@lucide/svelte/icons/circle-check";
import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
import type { PluginConnector } from "@yaa/contracts/plugin-manifest";
import { Button, Icon, MultiSelect, TextField } from "@yaa/ui";
import {
	readChoiceList,
	readFields,
	writeChoiceList,
} from "../overview/connector-choices.ts";
import type { ProjectConnectors } from "../overview/index.ts";
import ProjectRow from "./ProjectRow.svelte";

// The fields a signed-in tracker asks of the project, the ones that replace
// the others folded until opened, and how many open issues they select.
let {
	project,
	connectors,
	tracker,
}: {
	project: string;
	connectors: ProjectConnectors;
	tracker: PluginConnector;
} = $props();

const config = $derived(connectors.config(project));
const values = $derived(config ? readFields(config, tracker) : {});
const fields = $derived(tracker.projectFields ?? []);
const plain = $derived(fields.filter(({ advanced }) => advanced !== true));
const advanced = $derived(fields.filter(({ advanced }) => advanced === true));
const scope = $derived(connectors.scope(project));
const read = $derived(scope === "failed" ? undefined : scope);
const found = $derived(read?.open ?? null);
let advancedOpen = $state(false);
const showAdvanced = $derived(
	advancedOpen || advanced.some(({ key }) => (values[key] ?? "") !== ""),
);
const set = (key: string, text: string) =>
	connectors.setField(project, tracker.id, key, text);
</script>

{#snippet field(entry: (typeof fields)[number])}
	<ProjectRow
		title={entry.label}
		description={entry.description}
		reveal={entry.key}
	>
		<div class="w-field">
			{#if entry.kind === "choices"}
				<MultiSelect
					label={entry.label}
					placeholder={entry.placeholder}
					value={readChoiceList(values[entry.key] ?? "")}
					options={read?.choices[entry.key] ?? []}
					onchange={(chosen) => set(entry.key, writeChoiceList(chosen))}
				/>
			{:else}
				<TextField
					aria-label={entry.label}
					placeholder={entry.placeholder}
					value={values[entry.key] ?? ""}
					onchange={(event) => set(entry.key, event.currentTarget.value)}
				/>
			{/if}
		</div>
	</ProjectRow>
{/snippet}
{#each plain as entry (entry.key)}
	{@render field(entry)}
{/each}
{#if advanced.length > 0}
	{#if showAdvanced}
		{#each advanced as entry (entry.key)}
			{@render field(entry)}
		{/each}
	{:else}
		<button
			type="button"
			class="mx-3 flex items-center gap-1 rounded-control px-1 text-sm text-text-soft outline-focus hover:text-text focus-visible:outline-1"
			onclick={() => (advancedOpen = true)}
		>
			<Icon icon={ChevronRight} class="size-3.5" />
			Use a {advanced[0]?.label} instead
		</button>
	{/if}
{/if}
{#if found !== null}
	<div
		class="mx-3 mt-1 flex items-center gap-2 rounded-panel bg-menu px-3 py-2"
		role="status"
	>
		<Icon
			icon={found > 0 ? CircleCheck : CircleAlert}
			class={`size-4 ${found > 0 ? "text-state-done" : "text-state-attention"}`}
		/>
		<p class="flex-1 font-medium text-text">
			{found === 0
				? "No open issues found"
				: `${found} open ${found === 1 ? "issue" : "issues"} found`}
		</p>
		<Button variant="primary" onclick={() => connectors.openOverview(project)}>
			<Icon icon={LayoutDashboard} class="size-3.5" />
			Show in overview
		</Button>
	</div>
{/if}
