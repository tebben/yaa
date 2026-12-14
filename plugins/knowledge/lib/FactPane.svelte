<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import FactEditor from "./FactEditor.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// A fact of a space, or a new one, edited beside the space's facts.
let {
	knowledge,
	keys,
	space,
	fact,
}: {
	knowledge: Knowledge;
	keys: SectionKeys;
	space: Space;
	fact: number | "new";
} = $props();

const editing = $derived(fact === "new" ? undefined : knowledge.factOf(fact));
</script>

<div class="pane">
	<h2>{editing?.title ?? "New fact"}</h2>
	{#key fact}
		<FactEditor
			{knowledge}
			{keys}
			fact={editing}
			space={space.id}
			onclose={() => knowledge.showFact(null)}
		/>
	{/key}
</div>

<style>
.pane {
	height: 100%;
	overflow: auto;
	padding: var(--spacing-4_5);
}
h2 {
	max-width: var(--spacing-reading);
	margin: 0 auto var(--spacing-3);
	font-size: var(--text-title);
	font-weight: var(--font-weight-semibold);
}
.pane :global(form) {
	max-width: var(--spacing-reading);
	margin: 0 auto;
}
</style>
