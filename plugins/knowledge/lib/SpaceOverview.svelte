<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import DocumentsByTag from "./DocumentsByTag.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import RecentDocuments from "./RecentDocuments.svelte";
import SettingsBlock from "./SettingsBlock.svelte";
import SpaceSources from "./SpaceSources.svelte";
import SpaceStats from "./SpaceStats.svelte";

// A space at a glance: how many documents of which kinds, passages, facts
// and what is still processing; the sources that feed it, its documents by
// tag, and the documents added last.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();
</script>

<div class="overview">
	<SpaceStats {knowledge} {space} />
	<div class="columns">
		<div class="column">
			<SettingsBlock
				title="Sources"
				count={knowledge.sources.filter((source) => source.space === space.id)
					.length}
			>
				{#snippet actions()}
					<button
						type="button"
						class="link"
						onclick={() => knowledge.openSpace(space.id, "sources")}
					>
						Manage
					</button>
				{/snippet}
				<SpaceSources {knowledge} space={space.id} compact />
			</SettingsBlock>
			<DocumentsByTag {knowledge} {space} />
		</div>
		<div class="column">
			<SettingsBlock title="Recently added">
				{#snippet actions()}
					<button
						type="button"
						class="link"
						onclick={() => knowledge.openSpace(space.id, "documents")}
					>
						All documents
					</button>
				{/snippet}
				<RecentDocuments {knowledge} />
			</SettingsBlock>
		</div>
	</div>
</div>

<style>
.overview {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-4);
	max-width: var(--spacing-finder-width);
	margin: 0 auto;
}
.columns {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--spacing-4);
}
.column {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-4);
	min-width: 0;
}
.link {
	color: var(--color-accent);
	font-size: var(--text-xs);
}
.link:hover {
	text-decoration: underline;
}
</style>
