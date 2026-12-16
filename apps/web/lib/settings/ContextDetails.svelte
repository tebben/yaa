<script lang="ts">
import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import type { AgentResult } from "@yaa/contracts/context-rows";
import { Button, Icon } from "@yaa/ui";
import type { ContextLists } from "./context-lists.svelte.ts";
import LayerRow from "./LayerRow.svelte";
import type { SettingsController } from "./settings.svelte.ts";
import { detailLayers, layerBelow } from "./settings-layers.ts";

// The selected MCP server or skill: the value each layer gives it, what each
// agent does with it switched off, where it was found and what it costs.
let {
	settings,
	selected,
}: {
	settings: SettingsController;
	selected: NonNullable<ReturnType<ContextLists["selected"]>>;
} = $props();

const RESULTS: Record<AgentResult, string> = {
	"leaves-out": "leaves it out",
	"hides-tools": "hides its tools",
	"loads-anyway": "loads it anyway",
};

const row = $derived(selected.row);
// yaa's own server is a setting kept in the settings files; the rest yaa
// keeps itself.
const rows = $derived(
	detailLayers({
		scope: settings.scope,
		place: settings.scopePlace,
		dir: settings.dir ?? "",
		values: selected.values,
		fallback: true,
		origin: row.from ?? "default",
		reach: "worktree",
	}).map((layer) =>
		row.builtIn || layer.layer === "default"
			? layer
			: { ...layer, where: "Kept by yaa" },
	),
);
const below = $derived(layerBelow(rows));
const heading =
	"pt-3 pb-1 text-2xs font-semibold tracking-wider text-text-muted uppercase";
</script>

<div class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">
	<h3 class="font-mono text-lg font-semibold break-all">{row.name}</h3>
	{#if row.description}
		<p class="text-sm text-text-soft">{row.description}</p>
	{/if}
	<h4 class={heading}>Where the value comes from</h4>
	<ul class="flex flex-col divide-y divide-border rounded-panel bg-menu p-0.5">
		{#each rows as layer (layer.layer)}
			<LayerRow
				row={layer}
				value={layer.value === undefined
					? undefined
					: layer.value.value === true
						? "On"
						: "Off"}
			/>
		{/each}
	</ul>
	{#if row.setHere}
		<div class="pt-3">
			<Button onclick={() => settings.resetSelected()}>
				<Icon icon={RotateCcw} class="size-3.5" />
				Reset to {below?.title.toLowerCase() ?? "the layer below"}
			</Button>
		</div>
	{/if}
	{#if row.agents.length > 0}
		<h4 class={heading}>Agents</h4>
		<ul
			class="flex flex-col divide-y divide-border rounded-panel bg-menu p-0.5"
		>
			{#each row.agents as { title, result } (title)}
				<li class="flex items-center gap-2 px-2.5 py-1.5 text-xs">
					<span class="flex size-3.5 shrink-0 text-state-attention">
						{#if result === "loads-anyway"}
							<Icon icon={TriangleAlert} class="size-3.5" />
						{/if}
					</span>
					<span class="flex-1 text-text-soft">{title}</span>
					<span class="text-text-muted">{RESULTS[result]}</span>
				</li>
			{/each}
		</ul>
	{/if}
	{#if row.offIn.length > 0}
		<p class="pt-1.5 text-xs text-text-muted">
			Off in the configuration of {row.offIn.join(", ")}
		</p>
	{/if}
	<h4 class={heading}>Found in</h4>
	<ul class="flex flex-col gap-0.5 font-mono text-2xs break-all text-text-soft">
		{#each row.sources as source (source)}
			<li>{source}</li>
		{/each}
	</ul>
	<h4 class={heading}>Context</h4>
	<p class="text-xs text-text-soft">
		{row.tokens === undefined ? "Tools: unknown" : `~${row.tokens} tokens`}
	</p>
</div>
