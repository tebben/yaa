<script lang="ts">
import type { View } from "@yaa/contracts/views";
import { ContextMenu, ViewButton } from "@yaa/ui";
import type { ViewActions } from "./view-actions.ts";
import { viewMenu } from "./view-menu.ts";

// One view in the header: shown by a click, renamed by a double click, moved
// by dragging, and managed from its context menu.
let {
	worktree,
	view,
	position,
	count,
	current,
	named,
	shortcut,
	actions,
	ondragged,
	ondropped,
}: {
	worktree: string;
	view: View;
	position: number;
	count: number;
	current: boolean;
	named: boolean;
	shortcut: readonly string[] | undefined;
	actions: ViewActions;
	ondragged: () => void;
	ondropped: () => void;
} = $props();
</script>

<li
	draggable="true"
	ondragstart={(event) => {
		// A drag starts only with data.
		event.dataTransfer?.setData("text/plain", view.name);
		ondragged();
	}}
	ondragover={(event) => event.preventDefault()}
	ondrop={(event) => {
		event.preventDefault();
		ondropped();
	}}
	ondblclick={() => actions.rename(worktree, view.id)}
>
	<ContextMenu
		label="View {view.name}"
		items={() =>
			viewMenu({ worktree, view: view.id, position, count, actions })}
	>
		<ViewButton
			number={position + 1}
			name={view.name}
			{named}
			{shortcut}
			{current}
			onclick={() => actions.show(worktree, view.id)}
		/>
	</ContextMenu>
</li>
