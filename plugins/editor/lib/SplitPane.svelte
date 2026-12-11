<script lang="ts">
import X from "@lucide/svelte/icons/x";
import { FileIcon, IconButton } from "@yaa/ui";
import type { EditorPanelController } from "./editor-panel.svelte.ts";

// The file beside the one the tabs show, under a line that names it.
let { editor }: { editor: EditorPanelController } = $props();

const path = $derived(editor.split.path);
const cut = $derived(path?.lastIndexOf("/") ?? -1);
</script>

{#if path !== undefined}
	<section class="side" aria-label={`Beside: ${path}`}>
		<header>
			<FileIcon {path} class="icon" />
			<span class="name">{path.slice(cut + 1)}</span>
			{#if cut > 0}
				<span class="folder">{path.slice(0, cut)}</span>
			{/if}
			{#if editor.split.unsaved}
				<span class="dot" role="img" aria-label="Unsaved changes"></span>
			{/if}
			<span class="close">
				<IconButton
					icon={X}
					label="Close the split"
					size="row"
					tooltipSide="bottom"
					onclick={editor.split.close}
				/>
			</span>
		</header>
		<div
			class={["code", { hidden: !editor.split.hasText }]}
			{@attach editor.split.view.attach}
			{@attach editor.menu.code}
		></div>
		{#if !editor.split.hasText}
			<p class="note">This file has no text to show here.</p>
		{/if}
	</section>
{/if}

<style>
.side {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
	border-left: 1px solid var(--color-border);
}

header {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-row);
	padding: 0 var(--spacing-1) 0 var(--spacing-2);
	border-bottom: 1px solid var(--color-border);
	font-size: var(--text-sm);
	white-space: nowrap;
}

header :global(.icon) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.name {
	color: var(--color-text);
}

.folder {
	overflow: hidden;
	color: var(--color-text-muted);
	text-overflow: ellipsis;
}

.dot {
	flex: none;
	width: var(--spacing-1_5);
	height: var(--spacing-1_5);
	border-radius: 50%;
	background: var(--color-text-soft);
}

.close {
	margin-left: auto;
}

.code {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
}

.hidden {
	display: none;
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
}
</style>
