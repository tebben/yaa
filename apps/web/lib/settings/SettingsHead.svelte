<script lang="ts">
import Search from "@lucide/svelte/icons/search";
import { Icon } from "@yaa/ui";
import ScopeTray from "./ScopeTray.svelte";
import SettingsColumn from "./SettingsColumn.svelte";
import type { SettingsController } from "./settings.svelte.ts";

// The settings panel's header: the page, or how many settings the search
// found, and the scope tray where the page's settings reach past the app.
let { settings }: { settings: SettingsController } = $props();

const searching = $derived(settings.query.trim() !== "");
const found = $derived(
	settings.shown.reduce(
		(count, page) =>
			count +
			page.groups.reduce((sum, group) => sum + group.settings.length, 0),
		0,
	),
);
const projects = $derived(
	settings.projectChoices.map(({ id, name }) => ({ value: id, label: name })),
);
const worktrees = $derived(
	settings.worktreeChoices.map(({ id, branch }) => ({
		value: id,
		label: branch,
	})),
);
</script>

<div class="h-panel-header shrink-0 border-b border-border bg-panel-header">
	<SettingsColumn class="flex h-full items-center gap-2 pr-1.5 pl-3">
		{#if searching}
			<Icon icon={Search} class="size-3.5 shrink-0 text-text-soft" />
			<h1 class="truncate font-medium">
				{found === 1 ? "1 setting matches" : `${found} settings match`}
				<span class="font-mono text-sm">{settings.query.trim()}</span>
			</h1>
		{:else if settings.page}
			<Icon
				icon={settings.iconOf(settings.page)}
				class="size-3.5 shrink-0 text-text-soft"
			/>
			<h1 class="shrink-0 font-medium">{settings.page.title}</h1>
			<p class="min-w-0 truncate text-xs text-text-muted">
				{settings.page.description}
			</p>
		{/if}
		{#if settings.reach !== "app"}
			<div class="ml-auto shrink-0">
				<ScopeTray {settings} {projects} {worktrees} />
			</div>
		{/if}
	</SettingsColumn>
</div>
