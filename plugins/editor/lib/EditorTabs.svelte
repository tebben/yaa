<script lang="ts">
import { FileIcon, TabStrip } from "@yaa/ui";
import EditorActions from "./EditorActions.svelte";
import type { EditorGroups, GroupKey } from "./editor-groups.svelte.ts";
import type { EditorPanelController } from "./editor-panel.svelte.ts";

// One group's tabs, and what can be done with the file they show.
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
</script>

<TabStrip
	tabs={editor.tabs}
	label="Open files"
	empty="Editor"
	wrap={editor.wrapTabs}
	onselect={editor.select}
	ondblclick={editor.keep}
	onclose={editor.close}
	menu={editor.tabMenu}
>
	{#snippet icon(tab)}
		<FileIcon path={tab.icon} />
	{/snippet}
	{#snippet after()}
		<EditorActions {editor} {groups} {group} {keysFor} />
	{/snippet}
</TabStrip>
