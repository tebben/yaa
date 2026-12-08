<script lang="ts">
import { FileIcon, TabStrip } from "@yaa/ui";
import type { EditorPanelController } from "./editor-panel.svelte.ts";

let { editor }: { editor: EditorPanelController } = $props();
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
</TabStrip>
