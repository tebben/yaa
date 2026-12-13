<script lang="ts">
import Search from "@lucide/svelte/icons/search";
import { Icon, TextField } from "@yaa/ui";
import type { SettingsController } from "./settings.svelte.ts";
import { pageAppOnly, type SettingsPage } from "./settings-pages.ts";

// The left menu while the settings section is active: the search field and
// the pages: core's, the plugins' and, at a project's or worktree's scope,
// the project's own. At those scopes a page only the app sets is dimmed.
let { settings }: { settings: SettingsController } = $props();

const app = $derived(
	settings.pages.filter(({ plugin, project }) => !plugin && !project),
);
const plugins = $derived(settings.pages.filter(({ plugin }) => plugin));
const projects = $derived(settings.pages.filter(({ project }) => project));
const row =
	"yaa-row flex h-control w-full cursor-pointer items-center gap-2 px-3 text-left outline-none";
</script>

<div
	class="flex h-panel-header shrink-0 items-center justify-between border-b border-border/75 pr-1.5 pl-3"
>
	<h2 class="text-2xs font-semibold tracking-wider text-text-muted uppercase">
		Settings
	</h2>
</div>
<search class="mx-3 mt-2 mb-2">
	<TextField
		icon={Search}
		placeholder="Search settings"
		aria-label="Search settings"
		bind:value={() => settings.query, (text) => (settings.query = text)}
	/>
</search>
<div class="min-h-0 flex-1 overflow-y-auto">
	{@render list("App", app)}
	{#if plugins.length > 0}
		{@render list("Plugins", plugins)}
	{/if}
	{#if projects.length > 0}
		{@render list("Project", projects, settings.scopePlace.project?.name)}
	{/if}
</div>

{#snippet list(title: string, pages: readonly SettingsPage[], name?: string)}
	<h2
		class="mt-2.5 flex items-baseline gap-1.5 px-3 pb-1 text-2xs font-semibold tracking-wider text-text-muted uppercase"
	>
		{title}
		{#if name !== undefined}
			<span class="truncate font-mono font-normal tracking-normal normal-case"
				>{name}</span
			>
		{/if}
	</h2>
	<ul>
		{#each pages as page (page.id)}
			{@const current = settings.query === "" && settings.page?.id === page.id}
			{@const appOnly = settings.scope !== "app" && pageAppOnly(page)}
			<li>
				<button
					type="button"
					class={[
						row,
						current ? "yaa-row-selected text-text" : "text-text-soft",
					]}
					aria-current={current ? "page" : undefined}
					onclick={() => settings.show(page.id)}
				>
					<Icon icon={settings.iconOf(page)} class="size-3.5 text-text-muted" />
					<span class={["truncate", appOnly && "opacity-60"]}
						>{page.title}</span
					>
					{#if appOnly}
						<span class="ml-auto shrink-0 font-mono text-2xs text-text-muted"
							>app only</span
						>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
{/snippet}
