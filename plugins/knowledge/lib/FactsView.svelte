<script lang="ts">
import { Plus } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { bySpace, count } from "../format.ts";
import FactEditor from "./FactEditor.svelte";
import FactRow from "./FactRow.svelte";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import Page from "./Page.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";

// The rules agents must get right, grouped by space; the open one is edited
// in its place, a new one at the top.
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

const groups = $derived(
	bySpace(
		knowledge.facts,
		knowledge.spaces.map((s) => s.id),
	),
);
</script>

<Page
	title="Facts"
	description={`${count(knowledge.facts.length, "fact", "facts")} · rules agents must get right; pinned ones come first in a project's searches`}
>
	{#snippet actions()}
		<IconButton
			icon={Plus}
			label="New fact"
			shortcut={keys.keys("knowledge.newFact")}
			onclick={() => knowledge.edit("new")}
		/>
	{/snippet}
	{#if knowledge.editing === "new"}
		<Group title="New fact"
			><FactEditor {knowledge} {keys} fact={undefined} /></Group
		>
	{/if}
	{#each groups as group (group.space)}
		<Group
			title={knowledge.spaceName(group.space)}
			detail={String(group.facts.length)}
		>
			{#each group.facts as fact (fact.id)}
				{#if knowledge.editing === fact.id}
					<FactEditor {knowledge} {keys} {fact} />
				{:else}
					<FactRow {knowledge} {fact} />
				{/if}
			{/each}
		</Group>
	{:else}
		{#if knowledge.editing !== "new"}
			<p class="empty">
				No facts yet. A fact is a rule an agent should always follow, such as
				which cloud regions you may deploy to.
			</p>
		{/if}
	{/each}
</Page>

<style>
.empty {
	margin: 0;
	color: var(--color-text-muted);
}
</style>
