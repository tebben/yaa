<script lang="ts">
import { Kbd } from "@yaa/ui";
import SettingsColumn from "./SettingsColumn.svelte";
import type { SettingsScope } from "./settings-layers.ts";

// The keys of the settings screen, at the foot of its panel: the scopes'
// only as far as the page's settings reach.
let {
	shortcut,
	reach,
}: {
	shortcut: (command: string) => readonly string[] | undefined;
	reach: SettingsScope;
} = $props();

const layered = [
	{ command: "settings.scope.app", label: "app" },
	{ command: "settings.scope.project", label: "project, again to pick" },
	{ command: "settings.onlySetHere", label: "set here only" },
	{ command: "settings.reset", label: "reset to the layer below" },
];
const shown = $derived(
	[
		...(reach === "app" ? [] : layered),
		...(reach === "worktree"
			? [
					{
						command: "settings.scope.worktree",
						label: "worktree, again to pick",
					},
				]
			: []),
		{ command: "settings.focusMenu", label: "pages" },
	].flatMap(({ command, label }) => {
		const found = shortcut(command);
		return found === undefined ? [] : [{ keys: found, label }];
	}),
);
</script>

<div class="shrink-0 border-t border-border text-xs text-text-muted">
	<SettingsColumn class="flex flex-wrap gap-x-4 gap-y-1 px-3 py-1.5">
		{#each shown as { keys, label } (label)}
			<span class="flex items-center gap-1"><Kbd {keys} /> {label}</span>
		{/each}
	</SettingsColumn>
</div>
