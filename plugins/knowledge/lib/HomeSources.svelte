<script lang="ts">
import { Upload } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { ago } from "@yaa/ui";
import { sourceLabel, sourceReads } from "../format.ts";
import AddSourceMenu from "./AddSourceMenu.svelte";
import HomeGroup from "./HomeGroup.svelte";
import HomeRow from "./HomeRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";
import { sourceIcon } from "./source-icon.ts";

// Where a space's documents come from: each source with what it reads, how
// many documents it gave and when it last synced, then the uploads. A row
// shows its documents in the table.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: Space } = $props();

const sources = $derived(knowledge.spaceSources(space.id));
const uploads = $derived(
	space.documents - sources.reduce((sum, source) => sum + source.documents, 0),
);
</script>

<HomeGroup title="Sources">
	{#snippet action()}
		<AddSourceMenu {knowledge} {keys} look="link" />
	{/snippet}
	{#each sources as source (source.id)}
		<HomeRow
			icon={sourceIcon(source)}
			tone={source.kind === "requests" || source.kind === "issues"
				? "var(--color-tone-green)"
				: undefined}
			title={sourceLabel(source)}
			mono={source.kind === "folder" || source.kind === "files"}
			meta={sourceReads(source, knowledge.drives)}
			onopen={() =>
				knowledge.openSpace(space.id, { kind: "source", source: source.id })}
		>
			{#snippet end()}
				<span class={["end", { error: source.error !== null }]}>
					{source.documents} ·
					{source.error !== null
						? source.kind === "folder"
							? "not found"
							: "sync failed"
						: source.syncedAt === null
							? "not synced"
							: `synced ${ago(source.syncedAt, Date.now())}`}
				</span>
			{/snippet}
		</HomeRow>
	{/each}
	<HomeRow
		icon={Upload}
		title="Uploads"
		onopen={() => knowledge.openSpace(space.id, { kind: "uploads" })}
	>
		{#snippet end()}
			<span class="end">{uploads}</span>
		{/snippet}
	</HomeRow>
</HomeGroup>

<style>
.end {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}
.error {
	color: var(--color-state-error);
}
</style>
