<script lang="ts">
import type { EditorPanelController } from "./editor-panel.svelte.ts";
import MarkdownPreview from "./MarkdownPreview.svelte";

// The read view of the Markdown file on screen, while it is being read.
let { editor }: { editor: EditorPanelController } = $props();
</script>

{#if editor.readMode && editor.active?.document?.model}
	{#key editor.active.path}
		<div
			class="preview"
			tabindex="-1"
			{@attach (element) => {
				editor.setPreview(element);
				return () => editor.setPreview(undefined);
			}}
		>
			<MarkdownPreview
				model={editor.active.document.model}
				path={editor.active.path}
				toc={editor.toc}
				read={editor.readImage}
				fetch={editor.fetchImage}
				open={editor.openMarkdownFile}
			/>
		</div>
	{/key}
{/if}

<style>
.preview {
	display: flex;
	flex: 1;
	min-height: 0;
	outline: none;
}
</style>
