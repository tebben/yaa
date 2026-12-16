<script lang="ts">
import { CircleAlert, FolderSync, Sparkles } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { count, shortDate } from "../format.ts";
import { documentName } from "../table.ts";
import HomeGroup from "./HomeGroup.svelte";
import HomeRow from "./HomeRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// What in a space needs the user, each with the button that fixes it: a
// document that failed, a source whose sync failed, such as a folder that
// moved, and tags the model suggested.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

const broken = $derived(
	knowledge.spaceSources(space.id).filter((source) => source.error !== null),
);
const total = $derived(
	knowledge.failed.length + broken.length + knowledge.suggestions.length,
);
</script>

{#if total > 0}
	<HomeGroup title="Needs attention" count={total}>
		{#each knowledge.failed as document (document.id)}
			<HomeRow
				icon={CircleAlert}
				tone="var(--color-state-error)"
				title={`${documentName(document)} failed`}
				meta={document.error ?? undefined}
			>
				{#snippet end()}
					{#if document.waitingOcr > 0}
						<Button
							size="small"
							onclick={() => knowledge.openSettings(space.id)}
							>Set OCR model</Button
						>
					{:else}
						<Button
							size="small"
							onclick={() => void knowledge.retryDocument(document.id)}
							>Process again</Button
						>
					{/if}
				{/snippet}
			</HomeRow>
		{/each}
		{#each broken as source (source.id)}
			<HomeRow
				icon={FolderSync}
				tone="var(--color-state-attention)"
				title={source.kind === "folder"
					? `${source.ref} not found`
					: `${source.name}: ${source.error}`}
				meta={source.syncedAt === null
					? "Never synced"
					: `Last synced ${shortDate(source.syncedAt, Date.now())}`}
			>
				{#snippet end()}
					{#if source.kind === "folder"}
						<Button
							size="small"
							onclick={async () => {
								const path = await knowledge.pickFolder();
								if (path !== null)
									void knowledge.updateSource(source.id, source.filter, path);
							}}
							>Choose folder…</Button
						>
					{:else}
						<Button
							size="small"
							onclick={() => void knowledge.syncSource(source.id)}
							>Sync now</Button
						>
					{/if}
				{/snippet}
			</HomeRow>
		{/each}
		{#each knowledge.suggestions as tag (tag.value)}
			<HomeRow
				icon={Sparkles}
				tone="var(--color-accent)"
				title={`Suggested tag: ${tag.value}`}
				meta={count(tag.documents, "document", "documents")}
			>
				{#snippet end()}
					<Button
						size="small"
						onclick={() =>
							void knowledge.acceptSuggestions(space.id, [tag.value])}
						>Add to {tag.documents}</Button
					>
					<Button
						size="small"
						variant="ghost"
						onclick={() =>
							void knowledge.dismissSuggestions(space.id, [tag.value])}
						>Dismiss</Button
					>
				{/snippet}
			</HomeRow>
		{/each}
	</HomeGroup>
{/if}
