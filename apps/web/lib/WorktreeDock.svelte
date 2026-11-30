<script lang="ts">
import { Dock, type DockController } from "@yaa/ui/dock";
import { setPanelWorktree } from "./panel-worktree.ts";
import { EmptyView, type ViewsController } from "./views/index.ts";

// A worktree's grid, which shows the worktree's view while it is on screen
// and tells its panels the worktree they are in.
let {
	worktree,
	dock,
	visible,
	views,
	addKeys,
	onadd,
}: {
	worktree: string;
	dock: DockController;
	visible: boolean;
	views: ViewsController;
	addKeys: readonly string[] | undefined;
	onadd: () => void;
} = $props();
setPanelWorktree(() => worktree);
$effect(() => {
	if (visible) views.sync(worktree);
});
</script>

<Dock {dock}>
	{#snippet empty()}
		<EmptyView
			name={views.current(worktree)?.name ?? ""}
			shortcut={addKeys}
			{onadd}
			onpreset={(preset) => views.usePreset(worktree, preset)}
		/>
	{/snippet}
</Dock>
