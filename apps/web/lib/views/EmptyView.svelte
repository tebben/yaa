<script lang="ts">
import { LayoutDashboard, Plus } from "@lucide/svelte";
import { Button, Icon, Kbd } from "@yaa/ui";
import PresetCard from "./PresetCard.svelte";
import { type Preset, presets } from "./view-list.ts";

// What a view without panels shows, to start setting it up.
let {
	name,
	shortcut,
	onadd,
	onpreset,
}: {
	name: string;
	shortcut: readonly string[] | undefined;
	onadd: () => void;
	onpreset: (preset: Preset) => void;
} = $props();
</script>

<div
	class="flex size-full flex-col items-center justify-center gap-3 overflow-auto rounded-panel border border-dashed border-border-strong bg-surface p-4 text-center"
>
	<span class="rounded-overlay bg-accent-soft p-3.5 text-accent">
		<Icon icon={LayoutDashboard} class="size-6" />
	</span>
	<h2 class="text-heading font-semibold text-text">Set up {name}</h2>
	<p class="max-w-reading text-text-soft">
		Add the panels you need and arrange them your way. Every worktree of the
		project uses this layout.
	</p>
	<div class="mt-2 flex items-center gap-2">
		<Button variant="primary" onclick={onadd}>
			<Icon icon={Plus} class="size-4" />
			Add panel
		</Button>
		{#if shortcut}
			<Kbd keys={shortcut} />
		{/if}
	</div>
	<p class="mt-4 text-sm text-text-muted">or start from a preset</p>
	<div class="flex flex-wrap justify-center gap-3">
		{#each presets as preset (preset.id)}
			<PresetCard {preset} onclick={() => onpreset(preset)} />
		{/each}
	</div>
</div>
