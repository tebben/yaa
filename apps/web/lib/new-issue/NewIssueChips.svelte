<script lang="ts">
import Ellipsis from "@lucide/svelte/icons/ellipsis";
import Folder from "@lucide/svelte/icons/folder";
import Globe from "@lucide/svelte/icons/globe";
import Lock from "@lucide/svelte/icons/lock";
import X from "@lucide/svelte/icons/x";
import { Icon, IconButton, Menu } from "@yaa/ui";
import NewIssueField from "./NewIssueField.svelte";
import type { NewIssueController } from "./new-issue.svelte.ts";

// The form's top row: the yaa project, the tracker and repository, its
// visibility, chips the tracker asks for (Jira's project), the form's menu
// with Discard, and close.
let {
	form,
	projects,
}: {
	form: NewIssueController;
	projects: readonly { id: string; name: string }[];
} = $props();

let picking = $state(false);
let more = $state(false);
const tracker = $derived(
	form.tracker.kind === "found" ? form.tracker : undefined,
);
const chips = $derived(
	(tracker?.meta?.fields ?? []).filter(({ placement }) => placement === "chip"),
);
const visibility = $derived(tracker?.meta?.visibility);
</script>

<div class="flex items-center gap-1.5 border-b border-border px-3 py-2">
	<span class="rounded-control border border-border">
		<Menu
			icon={Folder}
			text={projects.find(({ id }) => id === form.project)?.name ?? "Project"}
			label="Project"
			items={projects.map(({ id, name }) => ({ value: id, label: name }))}
			value={form.project ?? ""}
			open={picking}
			onopenchange={(open) => (picking = open)}
			onselect={(id) => form.open(id)}
			side="bottom"
		/>
	</span>
	{#if tracker}
		<span
			class="flex h-control items-center rounded-control border border-border px-2 text-sm text-text-soft"
			>{tracker.title}</span
		>
	{/if}
	{#each chips as field (field.id)}
		<NewIssueField {form} {field} chip />
	{/each}
	{#if visibility === "public"}
		<span
			class="flex h-control items-center gap-1.5 rounded-control border border-state-attention/40 bg-state-attention/10 px-2 text-sm text-state-attention"
			><Icon icon={Globe} class="size-3.5" />Public</span
		>
	{:else if visibility !== undefined}
		<span
			class="flex h-control items-center gap-1.5 rounded-control px-1.5 text-sm text-text-muted"
			title={visibility === "internal" ? "Internal" : "Private"}
			><Icon icon={Lock} class="size-3.5" />{visibility === "internal"
				? "Internal"
				: "Private"}</span
		>
	{/if}
	<span class="ml-auto flex items-center">
		<Menu
			icon={Ellipsis}
			label="More"
			items={[{ value: "discard", label: "Discard" }]}
			value=""
			open={more}
			onopenchange={(open) => (more = open)}
			onselect={form.discard}
			side="bottom"
			align="end"
		/>
		<IconButton
			icon={X}
			label="Close, keeping the issue"
			onclick={form.close}
		/>
	</span>
</div>
