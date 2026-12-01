<script lang="ts">
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import { Icon } from "@yaa/ui";
import type { PanelProps } from "@yaa/ui/dock";
import PluginCard from "./PluginCard.svelte";
import { summarizePlugins } from "./plugin-manager.ts";
import { getPluginManager } from "./plugin-manager-context.ts";

// Plugin Manager panel: lists loaded and refused plugins, hot-reload status,
// build/load/render errors, and Svelte version mismatches
// (docs/spec/03-plugins.md).
let { kind }: PanelProps = $props();
const plugins = getPluginManager();
const state = $derived(plugins.state);
const list = $derived(summarizePlugins(state, plugins.uiError));
const errorCount = $derived(
	list.filter(({ status }) => status.kind !== "ok").length,
);
</script>

<section
	class="flex size-full flex-col overflow-y-auto bg-surface p-3"
	aria-label="Plugins"
	data-panel={kind}
>
	<header class="mb-3 flex flex-wrap items-center gap-2 text-sm text-text-soft">
		<span>{list.length} {list.length === 1 ? "plugin" : "plugins"}</span>
		{#if errorCount > 0}
			<span class="flex items-center gap-1 text-state-error">
				<Icon icon={TriangleAlert} class="size-3.5" />
				{errorCount} with {errorCount === 1 ? "error" : "errors"}
			</span>
		{/if}
		{#if state.watching}
			<span
				class="rounded-control border border-border px-1.5 py-0.5 text-xs text-state-done"
			>
				Hot reload
			</span>
		{/if}
		<span class="ml-auto font-mono text-xs text-text-muted">
			Svelte {plugins.appSvelteVersion}
		</span>
	</header>

	{#if state.hostStopped}
		<div
			class="mb-3 flex items-center gap-2 rounded-panel bg-menu p-3 text-sm text-state-error"
		>
			<Icon icon={TriangleAlert} class="size-4 shrink-0" />
			<p>
				The plugin host stopped after repeated crashes. Restart yaa, or save a
				fix to the backend that crashed it to start it again.
			</p>
		</div>
	{/if}

	<div class="flex flex-col gap-2">
		{#each list as plugin (plugin.key)}
			<PluginCard {plugin} watching={state.watching} />
		{:else}
			<p class="text-sm text-text-muted">No plugins found.</p>
		{/each}
	</div>
</section>
