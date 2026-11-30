<script lang="ts">
import { Pane } from "@yaa/ui";
import type { FilePreview } from "./file-preview.svelte.ts";

let { preview }: { preview: FilePreview } = $props();
</script>

<Pane title={preview.title}>
	{#if preview.problem}
		<p class="note">{preview.problem}</p>
	{/if}
	<div
		class={["code", { hidden: preview.empty || preview.problem }]}
		{@attach preview.attach}
	></div>
</Pane>

<style>
.code {
	flex: 1;
	min-height: 0;
}

.hidden {
	visibility: hidden;
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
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
