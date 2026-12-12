<script lang="ts">
import { Plus } from "@lucide/svelte";
import { Button } from "@yaa/ui";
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
	description="Short rules agents must get right. Pinned to a project, they come first in its agents' searches."
>
	{#snippet actions()}
		<Button
			variant="primary"
			title={`New fact (${keys.keys("knowledge.newFact").join(" ")})`}
			onclick={() => knowledge.edit("new")}
		>
			<Plus size={14} /> New fact
		</Button>
	{/snippet}
	{#if knowledge.editing === "new"}
		<Group title="New fact"
			><FactEditor {knowledge} {keys} fact={undefined} /></Group
		>
	{/if}
	{#each groups as group (group.space)}
		<Group
			title={knowledge.spaceName(group.space)}
			detail={count(group.facts.length, "fact", "facts")}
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
