<script lang="ts">
import { Eye } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { accessLabel, count } from "../format.ts";
import HomeAttention from "./HomeAttention.svelte";
import HomeGroup from "./HomeGroup.svelte";
import HomeRow from "./HomeRow.svelte";
import HomeSources from "./HomeSources.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";
import { spaceIcon } from "./space-icon.ts";

// A space's home, beside its table while no document is shown: what needs
// the user, its sources, its tags, which filter the table, and who reads it.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: Space } = $props();

const Icon = $derived(spaceIcon(space));
const KINDS = {
	user: "Space",
	project: "Project space",
	plugin: "Plugin space",
	bot: "Bot space",
};
const access = $derived(accessLabel(space, knowledge.readers));
const picked = $derived(knowledge.library.filters.selection.tags);
</script>

<div class="home">
	<div class="column">
		<h2>
			<span class="icon"><Icon size={16} /></span>{space.name}
		</h2>
		<p class="summary">
			{KINDS[space.kind]} · {count(space.documents, "document", "documents")}
		</p>
		<HomeAttention {knowledge} {space} />
		<HomeSources {knowledge} {keys} {space} />
		{#if knowledge.facets.tags.length > 0}
			<HomeGroup title="Tags" card={false}>
				<div class="tags">
					{#each knowledge.facets.tags as tag (tag.value)}
						<button
							type="button"
							class={["tag", { on: picked.includes(tag.value) }]}
							onclick={() => knowledge.library.filters.toggleTag(tag.value)}
						>
							{tag.value} <span class="n">{tag.documents}</span>
						</button>
					{/each}
				</div>
			</HomeGroup>
		{/if}
		<HomeGroup title="Access">
			<HomeRow
				icon={Eye}
				title={access === "Private" || access === "Only you"
					? "Only you"
					: `You, ${access}`}
			>
				{#snippet end()}
					<Button size="small" onclick={() => knowledge.openSettings(space.id)}
						>Edit access</Button
					>
				{/snippet}
			</HomeRow>
		</HomeGroup>
	</div>
</div>

<style>
.home {
	height: 100%;
	overflow: auto;
	padding: var(--spacing-4_5) var(--spacing-4_5) var(--spacing-4);
}
.column {
	max-width: var(--spacing-space-home);
	margin: 0 auto;
}
h2 {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	margin: 0;
	font-size: var(--text-title);
	font-weight: var(--font-weight-semibold);
}
.icon {
	display: grid;
	place-items: center;
	width: var(--spacing-rail-button);
	height: var(--spacing-rail-button);
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
.summary {
	margin: var(--spacing-1_5) 0 0
		calc(var(--spacing-rail-button) + var(--spacing-2_5));
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.tags {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
}
.tag {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	background: transparent;
	color: var(--color-text-soft);
	font: inherit;
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
	cursor: pointer;
}
.tag:hover {
	background: var(--color-hover);
}
.on {
	border-color: transparent;
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
.n {
	color: var(--color-text-muted);
	font-variant-numeric: tabular-nums;
}
</style>
