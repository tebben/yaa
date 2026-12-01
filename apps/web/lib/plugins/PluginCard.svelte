<script lang="ts">
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import { Icon } from "@yaa/ui";
import type { PluginSummary } from "./plugin-manager.ts";

let {
	plugin,
	watching,
}: {
	plugin: PluginSummary;
	watching: boolean;
} = $props();
</script>

<section
	class="flex flex-col gap-2 rounded-panel bg-menu p-3"
	aria-label={plugin.id}
>
	<div class="flex items-center gap-2">
		<h2 class="font-mono font-medium text-text">{plugin.id}</h2>
		{#if plugin.version !== undefined}
			<span class="font-mono text-xs text-text-muted">{plugin.version}</span>
		{/if}
		{#if watching && plugin.revision > 0}
			<span
				class="rounded-control border border-border px-1.5 py-0.5 font-mono text-xs text-text-soft"
			>
				r{plugin.revision}
			</span>
		{/if}
		{#if plugin.devOnly}
			<span
				class="rounded-control border border-border px-1.5 py-0.5 text-xs text-text-muted"
			>
				dev
			</span>
		{/if}
		<div class="ml-auto flex items-center gap-1.5 text-sm">
			{#if plugin.status.kind === "ok"}
				<span
					class={plugin.status.label === "Active"
						? "text-state-done"
						: "text-text-muted"}
				>
					{plugin.status.label}
				</span>
			{:else}
				<span class="flex items-center gap-1.5 text-state-error">
					<Icon icon={TriangleAlert} class="size-3.5" />
					{plugin.status.kind === "svelte-mismatch"
						? "Svelte mismatch"
						: plugin.status.kind === "refused"
							? "Refused"
							: plugin.status.label}
				</span>
			{/if}
		</div>
	</div>

	{#if plugin.parts.length > 0}
		<p class="text-xs text-text-muted">{plugin.parts.join(" · ")}</p>
	{/if}

	{#if plugin.status.kind === "svelte-mismatch"}
		<div class="flex flex-col gap-1.5 text-sm text-text-soft select-text">
			<p>
				Built with Svelte
				<span class="font-mono text-text">{plugin.status.builtVersion}</span>,
				app runs
				<span class="font-mono text-text">{plugin.status.appVersion}</span>.
				Rebuild with:
			</p>
			<pre
				class="overflow-x-auto rounded-control border border-border bg-chrome px-2 py-1.5 font-mono text-xs text-text"
			>{plugin.status.rebuildCommand}</pre>
			{#if plugin.status.keptPrevious}
				<p class="text-xs text-text-muted">
					Previous version is still running.
				</p>
			{/if}
		</div>
	{:else if plugin.status.kind === "refused"}
		<ul class="flex flex-col gap-1 text-sm text-text-soft select-text">
			{#each plugin.status.problems as problem, index (index)}
				<li>
					{#if problem.path.length > 0}
						<span class="font-mono text-text">{problem.path.join(".")}</span>:
					{/if}
					{problem.message}
				</li>
			{/each}
		</ul>
	{:else if plugin.status.kind === "error"}
		<div class="flex flex-col gap-1.5 select-text">
			<pre
				class="overflow-x-auto whitespace-pre-wrap rounded-control border border-border bg-chrome px-2 py-1.5 font-mono text-xs text-text-soft"
			>{plugin.status.message}</pre>
			{#if plugin.status.keptPrevious}
				<p class="text-xs text-text-muted">
					Previous version is still running.
				</p>
			{/if}
		</div>
	{/if}
</section>
