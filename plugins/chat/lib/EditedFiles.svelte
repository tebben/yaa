<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Button, FileIcon, Icon } from "@yaa/ui";
import type { EditedFile } from "./edited-files.ts";

// The files the agent changed in this chat, above the prompt: how many and
// how much, a list that opens, and Review, which opens the diffs.
let {
	files,
	onreview,
}: {
	files: readonly EditedFile[];
	// Opens a file's diff; the first one without a path.
	onreview: (path?: string) => void;
} = $props();

let open = $state(false);
const added = $derived(files.reduce((sum, file) => sum + file.added, 0));
const removed = $derived(files.reduce((sum, file) => sum + file.removed, 0));
</script>

{#if files.length > 0}
	<div class="edited">
		<div class="head">
			<button
				type="button"
				class="summary"
				data-nav
				aria-expanded={open}
				onclick={() => (open = !open)}
			>
				<Icon icon={open ? ChevronDown : ChevronRight} />
				<b>{files.length} {files.length === 1 ? "file" : "files"} changed</b>
				<span class="added">+{added}</span>
				<span class="removed">−{removed}</span>
			</button>
			<span class="review">
				<Button onclick={() => onreview()}>Review</Button>
			</span>
		</div>
		{#if open}
			<ul>
				{#each files as file (file.path)}
					<li>
						<button type="button" data-nav onclick={() => onreview(file.path)}>
							<FileIcon path={file.path} class="size-3.5" />
							<span class="path">{file.path}</span>
							<span class="added">+{file.added}</span>
							<span class="removed">−{file.removed}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}

<style>
.edited {
	margin-inline: var(--spacing-3);
	padding: var(--spacing-1) var(--spacing-1) var(--spacing-1) var(--spacing-3);
	border: 1px solid
		color-mix(in srgb, var(--color-border-strong) 55%, var(--color-border));
	border-bottom: 0;
	border-radius: var(--radius-overlay) var(--radius-overlay) 0 0;
	background: var(--color-menu);
	font-size: var(--text-sm);
}

.review :global(button) {
	height: var(--spacing-row);
	padding-inline: var(--spacing-2_5);
	border-color: color-mix(
		in srgb,
		var(--color-border-strong) 75%,
		var(--color-border)
	);
	background: var(--color-raised);
	color: var(--color-text);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
}

.review :global(button:hover) {
	border-color: var(--color-border-strong);
	background: var(--color-selection);
}

.head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
}

.summary {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	color: var(--color-text-soft);
	outline-color: var(--color-focus);
}

.summary b {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}

.summary :global(svg) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

ul {
	display: flex;
	flex-direction: column;
	padding: var(--spacing-1) var(--spacing-1) var(--spacing-1) 0;
}

li button {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	min-height: var(--spacing-row);
	padding: 0 var(--spacing-1);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	text-align: left;
	outline-color: var(--color-focus);
}

li button:hover {
	background: var(--color-hover);
	color: var(--color-text);
}

.path {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.added {
	color: var(--color-state-done);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}

.removed {
	color: var(--color-state-error);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
</style>
