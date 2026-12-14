<script lang="ts">
import { Plus } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import FactRow from "./FactRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// A space's facts, the rules agents must get right, in place of its
// documents; the one open shows beside the list.
let {
	knowledge,
	space,
	fact,
}: { knowledge: Knowledge; space: Space; fact: number | "new" | null } =
	$props();

const facts = $derived(knowledge.spaceFacts(space.id));
</script>

<div class="head">
	<span class="count"
		>{facts.length} {facts.length === 1 ? "fact" : "facts"}</span
	>
	<Button size="small" onclick={() => knowledge.showFact("new")}
		><Plus size={12} />New fact</Button
	>
</div>
<div class="rows">
	{#each facts as one (one.id)}
		<FactRow {knowledge} fact={one} shown={fact === one.id} />
	{:else}
		<p class="empty">No facts yet.</p>
	{/each}
</div>

<style>
.head {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	padding: var(--spacing-2) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.count {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.rows {
	flex: 1;
	min-height: 0;
	overflow: auto;
	padding: var(--spacing-1);
}
.empty {
	margin: var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
