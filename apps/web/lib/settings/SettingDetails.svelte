<script lang="ts">
import Info from "@lucide/svelte/icons/info";
import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
import { Button, Icon } from "@yaa/ui";
import ContextDetails from "./ContextDetails.svelte";
import { describeValue } from "./describe-value.ts";
import LayerRow from "./LayerRow.svelte";
import type { SettingsController } from "./settings.svelte.ts";
import { detailLayers, layerBelow } from "./settings-layers.ts";

// The selected setting: what it does, and the value each layer has, from
// the screen's scope down to the default, the one in use marked; with the
// file each is kept in (docs/design/ui.md, Settings screen).
let { settings }: { settings: SettingsController } = $props();

const setting = $derived(settings.selectedSetting);
const name = (id: string) =>
	settings.themes.choices.find((choice) => choice.id === id)?.label ?? id;
const rows = $derived(
	setting &&
		detailLayers({
			scope: settings.scope,
			place: settings.scopePlace,
			dir: settings.dir ?? "",
			values: settings.layersOf(setting.key),
			fallback: setting.spec.default,
			origin: settings.originOf(setting.key),
			reach: setting.spec.scope ?? "app",
		}),
);
const below = $derived(rows && layerBelow(rows));
// A row of the MCP and skills page, which is no setting.
const contextRow = $derived(
	setting === undefined
		? settings.context.selected(settings.selected)
		: undefined,
);
</script>

<aside
	class="flex w-settings-details shrink-0 flex-col overflow-hidden rounded-panel bg-surface"
	aria-label="Details"
>
	<div
		class="flex h-panel-header shrink-0 items-center gap-2 border-b border-border bg-panel-header px-3"
	>
		<Icon icon={Info} class="size-3.5 text-text-soft" />
		<h2 class="font-medium">Details</h2>
	</div>
	{#if setting && rows}
		<div class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">
			<h3 class="text-lg font-semibold">{setting.spec.title}</h3>
			<p class="font-mono text-2xs break-all text-text-muted">{setting.key}</p>
			{#if setting.spec.description}
				<p class="text-sm text-text-soft">{setting.spec.description}</p>
			{/if}
			<h4
				class="pt-3 pb-1 text-2xs font-semibold tracking-wider text-text-muted uppercase"
			>
				Where the value comes from
			</h4>
			<ul
				class="flex flex-col divide-y divide-border rounded-panel bg-menu p-0.5"
			>
				{#each rows as row (row.layer)}
					<LayerRow
						{row}
						value={row.value === undefined
							? undefined
							: describeValue(setting.spec, row.value.value, name)}
					/>
				{/each}
			</ul>
			{#if settings.originOf(setting.key) === settings.scope}
				<div class="pt-3">
					<Button onclick={() => settings.resetSelected()}>
						<Icon icon={RotateCcw} class="size-3.5" />
						Reset to {below?.title.toLowerCase() ?? "the layer below"}
					</Button>
				</div>
			{/if}
		</div>
	{:else if contextRow}
		<ContextDetails {settings} selected={contextRow} />
	{:else}
		<p class="p-3 text-sm text-text-muted">
			Move to a setting to see where its value comes from.
		</p>
	{/if}
</aside>
