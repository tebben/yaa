<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import type { Knowledge } from "./knowledge.svelte.ts";
import RecentDocuments from "./RecentDocuments.svelte";
import SettingsBlock from "./SettingsBlock.svelte";
import SpaceSources from "./SpaceSources.svelte";
import SpaceStats from "./SpaceStats.svelte";
import TagChip from "./TagChip.svelte";

// A space at a glance: how many documents of which kinds, passages, facts
// and what is still processing; the sources that feed it, its tags, and the
// documents added last.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

const TAGS = 16;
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
			<SettingsBlock title="Tags" count={knowledge.facets.tags.length}>
				{#snippet actions()}
					{#if knowledge.suggestions.length > 0}
						<button
							type="button"
							class="link"
							onclick={() => knowledge.openSpace(space.id, "settings")}
						>
							{knowledge.suggestions.length} suggested · in Settings
						</button>
					{/if}
				{/snippet}
				{#if knowledge.facets.tags.length > 0}
					<div class="tags">
						{#each knowledge.facets.tags.slice(0, TAGS) as tag (tag.value)}
							<TagChip
								tag={tag.value}
								documents={tag.documents}
								onshow={() => {
									knowledge.openSpace(space.id, "documents");
									knowledge.spaceFilters.toggleTag(tag.value);
								}}
								onrename={() => knowledge.openSpace(space.id, "settings")}
								onremove={() => void knowledge.removeTag(space.id, tag.value)}
							/>
						{/each}
					</div>
				{:else}
					<p class="empty">
						No tags yet. Tags come from sources, from you, and from the summary
						model, which picks from the list in Settings.
					</p>
				{/if}
			</SettingsBlock>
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
.tags {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
}
.empty {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
