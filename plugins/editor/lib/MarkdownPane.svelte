<script lang="ts">
import type { EditorPanelController } from "./editor-panel.svelte.ts";
import MarkdownPreview from "./MarkdownPreview.svelte";

// The read view of the Markdown file on screen, while it is being read.
let { editor }: { editor: EditorPanelController } = $props();
</script>

{#if editor.read.current === "markdown" &&
	editor.active?.target.kind === "report" &&
	editor.report.text !== undefined}
	<div
		class="preview"
		{@attach editor.menu.markdown}
		tabindex="-1"
		data-focus-entry-scope
		{@attach editor.read.attach}
	>
		<MarkdownPreview
			text={editor.report.text}
			path=""
			toc={editor.read.toc}
			read={editor.readImage}
			fetch={editor.fetchImage}
			open={editor.openMarkdownFile}
		/>
	</div>
{:else if editor.read.current === "markdown" &&
	editor.active?.document?.model &&
	editor.active.path !== undefined}
	{#key editor.active.path}
		<div
			class="preview"
			{@attach editor.menu.markdown}
			tabindex="-1"
			data-focus-entry-scope
			{@attach editor.read.attach}
		>
			<MarkdownPreview
				model={editor.active.document.model}
				path={editor.active.path}
				toc={editor.read.toc}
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
