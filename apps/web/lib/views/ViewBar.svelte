<script lang="ts">
import { Plus } from "@lucide/svelte";
import type { ViewNames } from "@yaa/contracts/settings";
import type { View } from "@yaa/contracts/views";
import { IconButton } from "@yaa/ui";
import ViewItem from "./ViewItem.svelte";
import type { ViewActions } from "./view-actions.ts";

// The worktree's views at the end of the header, by number
// (docs/decisions/0069). The button for a new one shows while the views are
// pointed at or have focus.
let {
	worktree,
	views,
	current,
	names,
	shortcut,
	newShortcut,
	actions,
}: {
	worktree: string;
	views: readonly View[];
	current: View | undefined;
	names: ViewNames;
	shortcut: (position: number) => readonly string[] | undefined;
	newShortcut: readonly string[] | undefined;
	actions: ViewActions;
} = $props();
// The view being dragged to another place.
let dragged = $state<string>();
</script>

<nav
	class="group ml-auto flex h-full shrink-0 items-center gap-1 pl-3"
	aria-label="Views"
>
	<span
		class="mr-1 flex opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
	>
		<IconButton
			icon={Plus}
			label="New view"
			shortcut={newShortcut}
			tooltipSide="bottom"
			onclick={() => actions.create(worktree)}
		/>
	</span>
	{#if names === "before" && current}
		<span class="mr-1 truncate font-medium text-text-soft">{current.name}</span>
	{/if}
	<ul class="flex items-center gap-0.5 rounded-control bg-menu p-0.5">
		{#each views as view, position (view.id)}
			<ViewItem
				{worktree}
				{view}
				{position}
				count={views.length}
				current={view.id === current?.id}
				named={names === "all" ||
					(names === "current" && view.id === current?.id)}
				shortcut={shortcut(position)}
				{actions}
				ondragged={() => (dragged = view.id)}
				ondropped={() => {
					if (dragged !== undefined) actions.move(worktree, dragged, position);
				}}
			/>
		{/each}
	</ul>
</nav>
