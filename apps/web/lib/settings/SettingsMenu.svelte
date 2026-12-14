<script lang="ts">
import Search from "@lucide/svelte/icons/search";
import { Icon, TextField } from "@yaa/ui";
import type { SettingsController } from "./settings.svelte.ts";
import type { SettingsPage } from "./settings-pages.ts";

// The left menu while the settings section is active: the search field and
// the pages: each project's own, core's and the plugins'.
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
	{#if projects.length > 0}
		{@render list("Projects", projects)}
	{/if}
	{@render list("App", app)}
	{#if plugins.length > 0}
		{@render list("Plugins", plugins)}
	{/if}
</div>

{#snippet list(title: string, pages: readonly SettingsPage[])}
	<h2
		class="mt-2.5 flex items-baseline gap-1.5 px-3 pb-1 text-2xs font-semibold tracking-wider text-text-muted uppercase"
	>
		{title}
	</h2>
	<ul>
		{#each pages as page (page.id)}
			{@const current = settings.query === "" && settings.page?.id === page.id}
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
					<span class="truncate">{page.title}</span>
				</button>
			</li>
		{/each}
	</ul>
{/snippet}
