<script lang="ts">
import { Kbd } from "@yaa/ui";

// The keys of the settings screen, at the foot of its panel.
let {
	shortcut,
}: { shortcut: (command: string) => readonly string[] | undefined } = $props();

const shown = $derived(
	[
		{ command: "settings.scope.app", label: "app" },
		{ command: "settings.scope.project", label: "project" },
		{ command: "settings.scope.worktree", label: "worktree, again to pick" },
		{ command: "settings.onlySetHere", label: "set here only" },
		{ command: "settings.reset", label: "reset to the layer below" },
		{ command: "settings.focusMenu", label: "pages" },
	].flatMap(({ command, label }) => {
		const found = shortcut(command);
		return found === undefined ? [] : [{ keys: found, label }];
	}),
);
</script>

<div
	class="flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-t border-border px-3 py-1.5 text-xs text-text-muted"
>
	{#each shown as { keys, label } (label)}
		<span class="flex items-center gap-1"><Kbd {keys} /> {label}</span>
	{/each}
</div>
