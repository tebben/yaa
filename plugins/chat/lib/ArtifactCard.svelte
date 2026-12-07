<script lang="ts">
import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right";
import {
	type Artifact,
	artifactKind,
	artifactUrl,
} from "@yaa/contracts/artifacts";
import { Icon } from "@yaa/ui";
import { artifactIcons, artifactKindLabel } from "./artifact-icons.ts";

// A version of an artifact where the agent published it, which opens in the
// editor. An image or a video shows itself in the tile, any other kind its
// icon.
let { artifact, onopen }: { artifact: Artifact; onopen: () => void } = $props();

const kind = $derived(artifactKind(artifact.file));
const url = $derived(artifactUrl(artifact.folder, artifact.file));
</script>

<button
	type="button"
	class="card"
	data-nav
	title={artifact.source}
	onclick={onopen}
>
	<span class="kind">
		{#if kind === "image"}
			<img src={url} alt="" loading="lazy" decoding="async">
		{:else if kind === "video"}
			<video src={url} muted preload="metadata" tabindex="-1"></video>
		{:else}
			<Icon icon={artifactIcons[kind]} />
		{/if}
	</span>
	<span class="text">
		<span class="title">{artifact.title}</span>
		<span class="meta">
			{artifactKindLabel[kind]}
			{#if artifact.version > 1}
				· v{artifact.version}
			{/if}
			{#if artifact.summary}
				· {artifact.summary}
			{/if}
		</span>
	</span>
	<span class="open"><Icon icon={ArrowUpRight} /></span>
</button>

<style>
.card {
	display: flex;
	align-items: center;
	gap: var(--spacing-3);
	width: 100%;
	padding: var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-raised);
	text-align: left;
	outline-color: var(--color-focus);
}

.card:hover {
	border-color: var(--color-accent);
}

.kind {
	display: grid;
	flex: none;
	place-items: center;
	width: calc(var(--spacing-row) * 2 + var(--spacing-2));
	height: calc(var(--spacing-row) + var(--spacing-3));
	overflow: hidden;
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}

.kind img,
.kind video {
	width: 100%;
	height: 100%;
	object-fit: cover;
	pointer-events: none;
}

.kind :global(svg) {
	width: var(--spacing-4);
	height: var(--spacing-4);
}

.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.title {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}

.meta {
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.open {
	flex: none;
	color: var(--color-text-muted);
}

.card:hover .open {
	color: var(--color-accent);
}

.open :global(svg) {
	width: var(--spacing-4);
	height: var(--spacing-4);
}
</style>
