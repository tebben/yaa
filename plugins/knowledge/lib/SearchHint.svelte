<script lang="ts">
import type { Knowledge } from "./knowledge.svelte.ts";
import ModelRow from "./ModelRow.svelte";

// What Search shows before a query: the models that change how it ranks,
// the embedding model and the reranker, while they are not on, and how a
// query matches.
let { knowledge }: { knowledge: Knowledge } = $props();

const offered = $derived(
	knowledge.models.filter(
		(model) =>
			(model.purpose === "embedding" || model.purpose === "rerank") &&
			model.state !== "ready",
	),
);
</script>

{#each offered as model (model.id)}
	<div class="offer"><ModelRow {knowledge} {model} /></div>
{/each}
<div class="hint">
	<p>
		Words match in any order, and the last one as the start of a word. Quote
		words to match them as a phrase.
	</p>
	{#if knowledge.models.some((model) => model.state === "ready")}
		<p>
			Passages that say the same in other words rank beside them, by meaning.
		</p>
	{/if}
	<p>
		Agents in your worktrees search the same way, with the facts pinned to their
		project first.
	</p>
</div>

<style>
.offer {
	margin-bottom: var(--spacing-2);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
.hint {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-3) var(--spacing-3_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.hint p {
	margin: 0;
}
</style>
