<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import type { Place } from "../format.ts";
import { documentName } from "../table.ts";
import FactPane from "./FactPane.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import ReadingMode from "./ReadingMode.svelte";
import SelectionPane from "./SelectionPane.svelte";
import SpaceHome from "./SpaceHome.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";
import Viewer from "./Viewer.svelte";

// The right of a space: the ticked documents' actions, the fact open, the
// document shown (in reading mode over the whole section), else the
// space's home.
let {
	knowledge,
	keys,
	place,
	space,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	place: Extract<Place, { kind: "space" | "search" }>;
	space: Space | undefined;
} = $props();

const fact = $derived(
	place.kind === "space" && place.view.kind === "facts" ? place.fact : null,
);
const open = $derived(
	place.shown !== null && knowledge.open?.document.id === place.shown.document
		? knowledge.open
		: undefined,
);
</script>

{#if space !== undefined && knowledge.library.selection.any}
	<SelectionPane {knowledge} {keys} {space} />
{:else if space !== undefined && fact !== null}
	<FactPane {knowledge} {keys} {space} {fact} />
{:else if place.shown !== null && open !== undefined}
	{@const shown = place.shown}
	{#if shown.reading}
		<ReadingMode
			label={documentName(open.document)}
			onclose={() => knowledge.setReading(false)}
		>
			{#key open.document.id}
				<Viewer
					{knowledge}
					{keys}
					content={open}
					{shown}
					query={place.query}
					reading
				/>
			{/key}
		</ReadingMode>
	{:else}
		{#key open.document.id}
			<Viewer
				{knowledge}
				{keys}
				content={open}
				{shown}
				query={place.query}
				reading={false}
			/>
		{/key}
	{/if}
{:else if place.shown === null && space !== undefined}
	<SpaceHome {knowledge} {keys} {space} />
{:else if place.shown === null}
	<p class="none">No document open</p>
{/if}

<style>
.none {
	margin: auto;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
