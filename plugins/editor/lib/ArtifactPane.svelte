<script lang="ts">
import type { ArtifactView } from "./artifact-view.svelte.ts";
import ImageCanvas from "./ImageCanvas.svelte";
import type { ImageZoom } from "./image-zoom.svelte.ts";
import MarkdownPreview from "./MarkdownPreview.svelte";

type ImageData = { data: string; mime: string };

// The artifact on screen, shown by its kind: a page in a sandboxed frame,
// which runs its scripts but reaches neither the app nor the network.
let {
	artifact,
	fetch,
	zoom,
}: {
	artifact: ArtifactView;
	fetch: (url: string) => Promise<ImageData>;
	zoom: ImageZoom;
} = $props();

// A link to a file opens the worktree's file of that name, which is not the
// artifact's: links to files in an artifact are not followed.
const followNoLinks = () => undefined;
</script>

{#if artifact.target && artifact.url}
	{@const { title, file } = artifact.target}
	{@const url = artifact.url}
	{#key url}
		{#if artifact.kind === "page" || artifact.kind === "pdf"}
			<!-- Focus that arrives at the panel goes into the page, which then
			     gets its keys and gives up the app's. -->
			<div class="preview" data-focus-entry-scope>
				{#if artifact.kind === "page"}
					<iframe
						class="frame"
						{title}
						src={url}
						sandbox="allow-scripts"
						data-focus-entry
					></iframe>
				{:else}
					<iframe class="frame" {title} src={url} data-focus-entry></iframe>
				{/if}
			</div>
		{:else if artifact.kind === "image"}
			<ImageCanvas {url} name={title} identity={url} {zoom} />
		{:else if artifact.kind === "video"}
			<div class="stage">
				<video src={url} controls><track kind="captions"></video>
			</div>
		{:else if artifact.kind === "other"}
			<p class="note">yaa cannot show {file}.</p>
		{:else if artifact.problem}
			<p class="note">{artifact.problem}</p>
		{:else if artifact.markdown !== undefined}
			<div class="preview" data-focus-entry-scope>
				<MarkdownPreview
					text={artifact.markdown}
					path={file}
					toc={false}
					read={artifact.readImage}
					{fetch}
					open={followNoLinks}
				/>
			</div>
		{/if}
	{/key}
{/if}

<style>
.frame {
	flex: 1;
	min-height: 0;
	border: none;
	/* A page whose colour scheme differs from its frame's is drawn on its own
	   canvas, so one that sets no background is on white, as in a browser,
	   not on the app's. */
	color-scheme: dark;
}

.stage {
	display: grid;
	flex: 1;
	grid-template: minmax(0, 1fr) / minmax(0, 1fr);
	place-items: center;
	min-height: 0;
	padding: var(--spacing-4);
}

video {
	max-width: 100%;
	max-height: 100%;
}

.preview {
	display: flex;
	flex: 1;
	min-height: 0;
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
}
</style>
