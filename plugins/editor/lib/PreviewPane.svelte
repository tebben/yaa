<script lang="ts">
import { FileIcon } from "@yaa/ui";
import type { FilePreview } from "./file-preview.svelte.ts";

let { preview }: { preview: FilePreview } = $props();

const split = $derived.by(() => {
	const path = preview.path;
	if (path === undefined) return undefined;
	const slash = path.lastIndexOf("/");
	return {
		name: path.slice(slash + 1),
		dir: slash > 0 ? path.slice(0, slash) : undefined,
	};
});
</script>

<section class="pane" aria-label="Preview">
	<header class="head" title={preview.path}>
		{#if split && preview.path}
			<FileIcon path={preview.path} class="icon" />
			<span class="name">{split.name}</span>
			{#if split.dir}
				<span class="dir">{split.dir}</span>
			{/if}
		{:else}
			<span class="empty">Preview</span>
		{/if}
	</header>
	<div class="stage">
		{#if preview.problem}
			<p class="note">{preview.problem}</p>
		{/if}
		<div
			class={["code", { hidden: preview.empty || preview.problem }]}
			{@attach preview.attach}
		></div>
	</div>
</section>

<style>
.pane {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
}

.head {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-footer);
	padding: 0 var(--spacing-3);
	overflow: hidden;
	border-bottom: 1px solid var(--color-border-strong);
	font-size: var(--text-xs);
	white-space: nowrap;
}

.head :global(.icon) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.name {
	flex: none;
	max-width: 100%;
	overflow: hidden;
	text-overflow: ellipsis;
	font-weight: var(--font-weight-medium);
	color: var(--color-text-soft);
}

.dir {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	color: var(--color-text-muted);
}

.empty {
	color: var(--color-text-muted);
}

.stage {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	background: var(--color-surface);
}

.code {
	flex: 1;
	min-height: 0;
}

.hidden {
	visibility: hidden;
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
	font-size: var(--text-sm);
	color: var(--color-text-muted);
}

.code :global(.search-match) {
	background: var(--color-accent-soft);
}

.code :global(.search-match.selected) {
	background: var(--color-focus);
}

.code :global(.search-line) {
	background: var(--color-selection);
}
</style>
