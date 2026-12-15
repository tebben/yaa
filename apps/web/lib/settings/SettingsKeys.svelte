<script lang="ts">
import { Kbd } from "@yaa/ui";
import SettingsColumn from "./SettingsColumn.svelte";
import { screenKeys } from "./screen-keys.ts";
import type { SettingsScope } from "./settings-layers.ts";

// The keys of the settings screen, at the foot of its panel: the scopes'
// only as far as the page's settings reach.
let {
	shortcut,
	reach,
	agents,
}: {
	shortcut: (command: string) => readonly string[] | undefined;
	reach: SettingsScope;
	// On the Agents page: the keys of its rows.
	agents: boolean;
} = $props();

const shown = $derived(screenKeys(reach, agents, shortcut));
</script>

<div class="shrink-0 border-t border-border text-xs text-text-muted">
	<SettingsColumn class="flex flex-wrap gap-x-4 gap-y-1 px-3 py-1.5">
		{#each shown as { keys, label } (label)}
			<span class="flex items-center gap-1"><Kbd {keys} /> {label}</span>
		{/each}
	</SettingsColumn>
</div>
