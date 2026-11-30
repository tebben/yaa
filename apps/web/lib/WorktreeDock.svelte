<script lang="ts">
import { Dock, type DockController } from "@yaa/ui/dock";
import { setPanelWorktree } from "./panel-worktree.ts";
import type { ViewsController } from "./views/index.ts";

// A worktree's grid, which shows the worktree's view while it is on screen
// and tells its panels the worktree they are in.
let {
	worktree,
	dock,
	visible,
	views,
}: {
	worktree: string;
	dock: DockController;
	visible: boolean;
	views: ViewsController;
} = $props();
setPanelWorktree(() => worktree);
$effect(() => {
	if (visible) views.sync(worktree);
});
</script>

<Dock {dock} />
