<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import { Menu } from "@yaa/ui";
import type { SettingsController } from "./settings.svelte.ts";
import type { SettingsScope } from "./settings-layers.ts";

// The settings screen's scope, as the header's views are: the app, the
// project and the worktree, each by its number; the project's and the
// worktree's open a list to pick another (docs/design/ui.md). The project
// and worktree show as far as the page's settings reach.
let {
	settings,
	projects,
	worktrees,
}: {
	settings: SettingsController;
	// The projects, and the scope project's worktrees, to pick from.
	projects: readonly { value: string; label: string }[];
	worktrees: readonly { value: string; label: string }[];
} = $props();

const place = $derived(settings.scopePlace);
</script>

{#snippet scope(
	which: SettingsScope,
	number: number,
	name: string,
	mono: boolean,
)}
	<button
		type="button"
		class="inline-flex h-control min-w-control cursor-pointer items-center gap-1.5 rounded-control px-2 text-sm text-text-muted outline-focus hover:bg-hover hover:text-text focus-visible:outline-1 aria-[current=true]:bg-selection aria-[current=true]:font-medium aria-[current=true]:text-text"
		aria-current={settings.scope === which}
		onclick={() => settings.selectScope(which)}
	>
		<span class="font-mono text-xs tabular-nums">{number}</span>
		<span class={["max-w-field truncate", mono && "font-mono text-xs"]}
			>{name}</span
		>
	</button>
{/snippet}

<fieldset
	class="flex min-w-0 items-center gap-0.5 rounded-control bg-menu p-0.5"
	aria-label="Scope"
>
	{@render scope("app", 1, "App", false)}
	{#if place.project !== undefined}
		{@render scope("project", 2, place.project.name, true)}
		<Menu
			label="Pick a project"
			items={projects}
			value={place.project.id}
			icon={ChevronDown}
			open={settings.picking === "project"}
			onopenchange={(open) => (settings.picking = open ? "project" : undefined)}
			onselect={(id) => {
				settings.pickProject(id);
				settings.scope = "project";
			}}
			side="bottom"
			align="end"
		/>
	{/if}
	{#if place.worktree !== undefined && settings.reach === "worktree"}
		{@render scope("worktree", 3, place.worktree.branch, true)}
		<Menu
			label="Pick a worktree"
			items={worktrees}
			value={place.worktree.id}
			icon={ChevronDown}
			open={settings.picking === "worktree"}
			onopenchange={(open) =>
				(settings.picking = open ? "worktree" : undefined)}
			onselect={(id) => {
				settings.pickWorktree(id);
				settings.scope = "worktree";
			}}
			side="bottom"
			align="end"
		/>
	{/if}
</fieldset>
