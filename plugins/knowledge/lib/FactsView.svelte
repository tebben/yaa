<script lang="ts">
import { Plus } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { bySpace, count } from "../format.ts";
import FactEditor from "./FactEditor.svelte";
import FactRow from "./FactRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";
import ViewHead from "./ViewHead.svelte";

// The rules agents must get right, by space, and the open one edited beside
// them.
let { knowledge, keys }: { knowledge: Knowledge; keys: SectionKeys } = $props();

const groups = $derived(
	bySpace(
		knowledge.facts,
		knowledge.spaces.map((s) => s.id),
	),
);
const editing = $derived(
	typeof knowledge.editing === "number"
		? [...knowledge.facts, ...knowledge.inbox].find(
				(f) => f.id === knowledge.editing,
			)
		: undefined,
);
</script>

<div class="facts">
	<section class="list" aria-label="Facts">
		<ViewHead
			title="Facts"
			detail={count(knowledge.facts.length, "fact", "facts")}
		>
			{#snippet actions()}
				<IconButton
					icon={Plus}
					label="New fact"
					shortcut={keys.keys("knowledge.newFact")}
					onclick={() => knowledge.edit("new")}
				/>
			{/snippet}
		</ViewHead>
		<div class="scroll">
			{#each groups as group (group.space)}
				<h3 class="heading">
					{knowledge.spaceName(group.space)} <span>{group.facts.length}</span>
				</h3>
				{#each group.facts as fact (fact.id)}
					<FactRow {knowledge} {fact} />
				{/each}
			{:else}
				<p class="empty">
					No facts yet. A fact is a rule an agent should always follow, such as
					where you may deploy.
				</p>
			{/each}
		</div>
	</section>
	<section class="open" aria-label="Fact">
		{#if knowledge.editing === "new" || editing !== undefined}
			{#key knowledge.editing}
				<FactEditor {knowledge} {keys} fact={editing} />
			{/key}
		{:else}
			<p class="empty pick">Pick a fact to edit it, or add one.</p>
		{/if}
	</section>
</div>

<style>
.facts {
	display: grid;
	grid-template-columns: minmax(var(--spacing-panel-min), 2fr) 3fr;
	height: 100%;
	min-height: 0;
}
.list,
.open {
	display: flex;
	flex-direction: column;
	min-height: 0;
}
.list {
	border-right: 1px solid var(--color-border);
}
.scroll {
	flex: 1;
	min-height: 0;
	padding: var(--spacing-1) 0 var(--spacing-3);
	overflow-y: auto;
}
.heading {
	display: flex;
	gap: var(--spacing-1_5);
	margin: var(--spacing-3) var(--spacing-4) var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-medium);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}
.empty {
	margin: var(--spacing-3) var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
.pick {
	margin-top: var(--spacing-panel-header);
}
</style>
