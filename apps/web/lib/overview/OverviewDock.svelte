<script lang="ts">
import { Dock, type DockController } from "@yaa/ui/dock";
import { setPanelProject } from "../panel-project.ts";
import EmptyOverview from "./EmptyOverview.svelte";
import type { OverviewController } from "./overview.svelte.ts";

// A project's overview grid, synced when shown and telling its panels the
// project they belong to.
let {
	project,
	dock,
	visible,
	overview,
	addKeys,
	onadd,
}: {
	project: string;
	dock: DockController;
	visible: boolean;
	overview: OverviewController;
	addKeys: readonly string[] | undefined;
	onadd: () => void;
} = $props();
setPanelProject(() => project);
$effect(() => {
	if (visible) overview.sync(project);
});
</script>

<section
	class="size-full"
	aria-label={visible ? "Project overview" : undefined}
>
	<Dock {dock}>
		{#snippet empty()}
			<EmptyOverview
				shortcut={addKeys}
				{onadd}
				onreset={() => overview.reset(project)}
			/>
		{/snippet}
	</Dock>
</section>
