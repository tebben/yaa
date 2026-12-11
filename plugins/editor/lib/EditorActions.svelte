<script lang="ts">
import Columns2 from "@lucide/svelte/icons/columns-2";
import X from "@lucide/svelte/icons/x";
import { keyParts } from "@yaa/commands/key-chord";
import { IconButton } from "@yaa/ui";
import type { EditorGroups, GroupKey } from "./editor-groups.svelte.ts";
import type { EditorPanelController } from "./editor-panel.svelte.ts";

// What a group's tabs end with: showing the file on screen in the other
// group, and on the second group, closing the split.
let {
	editor,
	groups,
	group,
	keysFor,
}: {
	editor: EditorPanelController;
	groups: EditorGroups;
	group: GroupKey;
	keysFor: (command: string) => readonly string[];
} = $props();

const shortcut = (command: string) => {
	const [key] = keysFor(command);
	return key === undefined ? undefined : keyParts(key);
};
</script>

{#if editor.active !== undefined || group === "second"}
	<div class="actions" role="toolbar" aria-label="Editor actions">
		{#if editor.active !== undefined}
			<IconButton
				icon={Columns2}
				label={groups.split ? "Open in the other group" : "Split right"}
				shortcut={shortcut("editor.splitRight")}
				tooltipSide="bottom"
				onclick={() => {
					groups.focus(group);
					groups.splitRight();
				}}
			/>
		{/if}
		{#if group === "second"}
			<IconButton
				icon={X}
				label="Close the split"
				shortcut={shortcut("editor.closeSplit")}
				tooltipSide="bottom"
				onclick={groups.closeSplit}
			/>
		{/if}
	</div>
{/if}

<style>
.actions {
	display: flex;
	align-items: center;
	gap: var(--spacing-0_5);
}
</style>
