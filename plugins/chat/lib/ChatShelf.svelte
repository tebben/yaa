<script lang="ts">
import FilePlus from "@lucide/svelte/icons/file-plus";
import { type Artifact, artifactKind } from "@yaa/contracts/artifacts";
import { Button, FileIcon, Icon } from "@yaa/ui";
import { artifactIcons, artifactKindLabel } from "./artifact-icons.ts";
import type { ChatArtifacts } from "./chat-artifacts.ts";
import type { EditedFile } from "./edited-files.ts";
import ShelfSection from "./ShelfSection.svelte";

// What the agent made in this chat, above the prompt: its artifacts, with the
// files it wrote outside the worktree to keep as one, and the files it
// changed, with Review, which opens the diffs.
let {
	artifacts,
	files,
	onopen,
	onkeep,
	onreview,
}: {
	artifacts: ChatArtifacts;
	files: readonly EditedFile[];
	onopen: (artifact: Artifact) => void;
	onkeep: (path: string) => void;
	// Opens a file's diff; the first one without a path.
	onreview: (path?: string) => void;
} = $props();

const added = $derived(files.reduce((sum, file) => sum + file.added, 0));
const removed = $derived(files.reduce((sum, file) => sum + file.removed, 0));
const made = $derived(artifacts.artifacts.length + artifacts.outside.length);
const plural = (count: number, one: string, many: string) =>
	`${count} ${count === 1 ? one : many}`;
</script>

{#if made > 0 || files.length > 0}
	<div class="shelf">
		{#if made > 0}
			<ShelfSection>
				{#snippet summary()}
					{@const unkept = plural(
						artifacts.outside.length,
						"file outside the worktree",
						"files outside the worktree",
					)}
					{#if artifacts.artifacts.length === 0}
						<b>{unkept}</b>
					{:else}
						<b>{plural(artifacts.artifacts.length, "artifact", "artifacts")}</b>
						{#if artifacts.outside.length > 0}
							<span class="unkept">{unkept}</span>
						{/if}
					{/if}
				{/snippet}
				{#each artifacts.artifacts as artifact (artifact.id)}
					{@const kind = artifactKind(artifact.file)}
					<li>
						<button type="button" data-nav onclick={() => onopen(artifact)}>
							<Icon icon={artifactIcons[kind]} />
							<span class="name">{artifact.title}</span>
							{#if artifact.version > 1}
								<span class="version">v{artifact.version}</span>
							{/if}
							<span class="kind">{artifactKindLabel[kind]}</span>
						</button>
					</li>
				{/each}
				{#each artifacts.outside as path (path)}
					<li class="outside">
						<span class="row" title={path}>
							<Icon icon={FilePlus} />
							<span class="path">{path}</span>
						</span>
						<span class="action">
							<Button onclick={() => onkeep(path)}>Keep</Button>
						</span>
					</li>
				{/each}
			</ShelfSection>
		{/if}
		{#if files.length > 0}
			<ShelfSection>
				{#snippet summary()}
					<b>{plural(files.length, "file", "files")} changed</b>
					<span class="added">+{added}</span>
					<span class="removed">−{removed}</span>
				{/snippet}
				{#snippet actions()}
					<span class="action">
						<Button onclick={() => onreview()}>Review</Button>
					</span>
				{/snippet}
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
			</ShelfSection>
		{/if}
	</div>
{/if}

<style>
/* Apart from the prompt below it, and never taller than about a third of a
   short panel: an open list scrolls. */
.shelf {
	display: flex;
	flex-direction: column;
	max-height: calc(var(--spacing-row) * 11);
	margin-bottom: var(--spacing-2);
	border: 1px solid
		color-mix(in srgb, var(--color-border-strong) 55%, var(--color-border));
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
	font-size: var(--text-sm);
	overflow: hidden;
}

.action :global(button) {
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

.action :global(button:hover) {
	border-color: var(--color-border-strong);
	background: var(--color-selection);
}

li > button,
.row {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	min-width: 0;
	min-height: var(--spacing-row);
	padding: 0 var(--spacing-2);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	text-align: left;
	outline-color: var(--color-focus);
}

li > button:hover {
	background: var(--color-hover);
	color: var(--color-text);
}

li :global(svg) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.outside {
	display: flex;
	align-items: center;
	padding-right: var(--spacing-1);
}

.outside .row {
	color: var(--color-text-muted);
}

.name {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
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

.version {
	flex: none;
	padding: 0 var(--spacing-1_5);
	border-radius: var(--radius-chip);
	background: var(--color-pressed);
	color: var(--color-text-soft);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
}

.kind {
	flex: none;
	margin-left: auto;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.unkept {
	color: var(--color-state-attention);
	font-size: var(--text-xs);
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
