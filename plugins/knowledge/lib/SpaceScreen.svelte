<script lang="ts">
import { ResizeHandle } from "@yaa/ui";
import type { Place } from "../format.ts";
import DropOverlay from "./DropOverlay.svelte";
import { createDropZone } from "./drop-zone.svelte.ts";
import EmptySpace from "./EmptySpace.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import Library from "./Library.svelte";
import RightPane from "./RightPane.svelte";
import SpaceSheets from "./SpaceSheets.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// From how wide a screen the table takes two fifths of it, and below how
// wide one it keeps to its narrowest, without the Source column.
const WIDE_SCREEN = 2000;
const NARROW_SCREEN = 1100;

// A space as one screen (docs/spec/16-knowledge-base.md, Knowledge
// section): its table on the left and, on the right, what the table picks:
// the space's home, a document, the ticked documents' actions or a fact.
// A space with nothing in it shows the ways to add. Files dropped anywhere
// on it upload to it. A search of every space has the same layout.
let {
	knowledge,
	keys,
	place,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	place: Extract<Place, { kind: "space" | "search" }>;
} = $props();

const space = $derived(
	place.kind === "space" ? knowledge.spaceOf(place.space) : undefined,
);
const empty = $derived(
	space !== undefined &&
		space.documents === 0 &&
		space.facts === 0 &&
		knowledge.spaceSources(space.id).length === 0 &&
		place.query === "",
);
const zone = createDropZone((files) => {
	if (space !== undefined) void knowledge.drop(space.id, files);
});
// The table's width as dragged; until then 520 px, two fifths of a wide
// screen, where it has room for its Kind and Tags columns, or 360 px on a
// narrow one.
let dragged = $state<number | undefined>(undefined);
let shell = $state(0);
const width = $derived(
	dragged ??
		(shell >= WIDE_SCREEN
			? Math.round(shell * 0.4)
			: shell < NARROW_SCREEN
				? 360
				: 520),
);
</script>

<section
	class="screen"
	aria-label={space?.name ?? "Search all spaces"}
	bind:clientWidth={shell}
	ondragover={space === undefined ? undefined : zone.ondragover}
	ondragleave={zone.ondragleave}
	ondrop={zone.ondrop}
>
	{#if empty && space !== undefined}
		<EmptySpace {knowledge} {keys} {space} />
	{:else}
		<div class="library" id="kb-library" style:width={`${width}px`}>
			<Library {knowledge} {keys} {place} {space} />
			<ResizeHandle
				label="Width of the documents table"
				controls="kb-library"
				value={width}
				defaultValue={520}
				min={360}
				max={Math.max(360, shell - 400)}
				step={16}
				onchange={(next) => {
					dragged = next;
				}}
			/>
		</div>
		<div class="pane">
			<RightPane {knowledge} {keys} {place} {space} />
		</div>
	{/if}
	{#if zone.dragging && space !== undefined}
		<DropOverlay name={space.name} count={zone.count} />
	{/if}
	{#if space !== undefined}
		<SpaceSheets {knowledge} {keys} {space} />
	{/if}
</section>

<style>
.screen {
	position: relative;
	display: flex;
	gap: var(--spacing-panel-gap);
	height: 100%;
	min-height: 0;
	padding: var(--spacing-panel-gap);
	background: var(--color-grid);
}
.library {
	position: relative;
	display: flex;
	flex: none;
	flex-direction: column;
	min-width: var(--spacing-library-min);
	max-width: calc(100% - var(--spacing-panel-min));
	min-height: 0;
	overflow: hidden;
	border-radius: var(--radius-panel);
	background: var(--color-surface);
}
.library :global(.resize-handle) {
	right: calc(var(--spacing-panel-gap) / -2);
}
.pane {
	position: relative;
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
	overflow: hidden;
	border-radius: var(--radius-panel);
	background: var(--color-surface);
}
</style>
