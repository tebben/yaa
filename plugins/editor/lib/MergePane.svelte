<script lang="ts">
import type { EditorPanelController } from "./editor-panel.svelte.ts";
import MergeNotice from "./MergeNotice.svelte";
import MergeSides from "./MergeSides.svelte";
import MergeToolbar from "./MergeToolbar.svelte";

// What the merge view shows above the file's text.
let {
	editor,
	keysFor,
}: {
	editor: EditorPanelController;
	keysFor: (command: string) => readonly string[];
} = $props();
const merge = $derived(editor.merge);
</script>

<MergeNotice
	{merge}
	onopen={() => {
		if (merge.file) editor.openFile(merge.file.path);
	}}
/>
{#if merge.file?.change && merge.mergeable}
	<MergeSides
		{merge}
		worktree={editor.worktree}
		settings={editor.settings}
		jumpText={editor.jumpText}
	/>
	<MergeToolbar {merge} {keysFor} />
{/if}
