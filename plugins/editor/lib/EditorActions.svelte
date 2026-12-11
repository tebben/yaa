<script lang="ts">
import BookOpen from "@lucide/svelte/icons/book-open";
import Columns2 from "@lucide/svelte/icons/columns-2";
import Image from "@lucide/svelte/icons/image";
import ListTree from "@lucide/svelte/icons/list-tree";
import { keyParts } from "@yaa/commands/key-chord";
import { IconButton } from "@yaa/ui";
import type { EditorPanelController } from "./editor-panel.svelte.ts";

// What can be done with the file the tabs show, at the end of the tabs: read
// it in place of its text, and put it beside the tabs.
let {
	editor,
	keysFor,
}: {
	editor: EditorPanelController;
	keysFor: (command: string) => readonly string[];
} = $props();

const reading = {
	markdown: { icon: BookOpen, label: "Read view" },
	svg: { icon: Image, label: "Show the image" },
};

const shortcut = (command: string) => {
	const [key] = keysFor(command);
	return key === undefined ? undefined : keyParts(key);
};
const read = $derived(editor.read);
</script>

{#if read.toggleable || editor.split.offered || editor.split.path !== undefined}
	<div class="actions" role="toolbar" aria-label="Editor actions">
		{#if read.current === "markdown"}
			<IconButton
				icon={ListTree}
				label="Show table of contents"
				shortcut={shortcut("editor.toggleMarkdownToc")}
				tooltipSide="bottom"
				pressed={read.toc}
				onclick={read.toggleToc}
			/>
		{/if}
		{#if read.toggleable}
			<IconButton
				icon={reading[read.toggleable].icon}
				label={reading[read.toggleable].label}
				shortcut={shortcut("editor.togglePreview")}
				tooltipSide="bottom"
				pressed={read.current !== undefined}
				onclick={read.toggle}
			/>
		{/if}
		<IconButton
			icon={Columns2}
			label={editor.split.path === undefined
				? "Split right"
				: "Close the split"}
			tooltipSide="bottom"
			pressed={editor.split.path !== undefined}
			onclick={editor.split.toggle}
		/>
	</div>
{/if}

<style>
.actions {
	display: flex;
	align-items: center;
	gap: var(--spacing-0_5);
}
</style>
