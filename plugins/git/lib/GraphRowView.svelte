<script lang="ts">
import ArrowDown from "@lucide/svelte/icons/arrow-down";
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import { Icon } from "@yaa/ui";
import { age } from "./commit-text.ts";
import GraphLanes from "./GraphLanes.svelte";
import type { GraphRow } from "./graph-lanes.ts";
import type { GraphEntry, GraphPanelController } from "./graph-panel.svelte.ts";
import RefChip from "./RefChip.svelte";

// One commit, or the uncommitted changes: its place in the graph, what it
// says, and as there is room its refs, author, age and hash.
let {
	graph,
	entry,
	row,
	shown,
}: {
	graph: GraphPanelController;
	entry: GraphEntry;
	row: GraphRow;
	shown: number;
} = $props();
const commit = $derived(entry.commit);
const node = $derived(
	commit === undefined ? "work" : commit.head ? "head" : commit.place,
);
</script>

<button
	type="button"
	class={["commit", commit?.place, { open: graph.unfolded === entry.hash }]}
	aria-expanded={graph.unfolded === entry.hash}
	data-row
	data-commit={commit?.hash}
	onclick={() => graph.toggle(entry.hash)}
	onpointerenter={(event) => {
		if (commit) graph.card.enter(commit.hash, event.currentTarget);
	}}
	onpointerleave={graph.card.leave}
>
	<GraphLanes {row} {shown} {node} />
	{#if commit?.place === "local"}
		<span class="flow" title="Not pushed">
			<Icon icon={ArrowUp} class="size-3.5" />
		</span>
	{:else if commit?.place === "remote"}
		<span class="flow" title="Not pulled">
			<Icon icon={ArrowDown} class="size-3.5" />
		</span>
	{/if}
	{#if commit}
		<span class="subject">{commit.subject}</span>
		{#each commit.refs as at (`${at.kind}/${at.name}`)}
			<RefChip {at} />
		{/each}
		<span class="author">{commit.author}</span>
		<span class="age">{age(commit.authoredAt, graph.now)}</span>
		<span class="hash">{commit.hash.slice(0, 7)}</span>
	{:else}
		<span class="subject">Uncommitted changes ({graph.changes.length})</span>
	{/if}
</button>

<style>
.commit {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	width: 100%;
	height: var(--spacing-control);
	padding-right: var(--spacing-3);
	overflow: hidden;
	text-align: left;
	white-space: nowrap;
	font-size: var(--text-sm);
	outline: none;
}

.commit:hover,
.commit:focus-visible {
	background: var(--color-hover);
}

.open {
	background: var(--color-selection);
}

.flow {
	display: flex;
	flex: none;
	color: var(--color-accent);
}

.remote .flow,
.remote .subject,
.commit:not([data-commit]) .subject {
	color: var(--color-text-muted);
}

.subject {
	flex: 1;
	min-width: var(--spacing-control);
	overflow: hidden;
	text-overflow: ellipsis;
}

.author,
.age,
.hash {
	flex: none;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
}

.author {
	width: 7rem;
	color: var(--color-text-soft);
}

.age {
	width: 2.5rem;
	text-align: right;
}

.hash {
	width: 4rem;
	font-family: var(--font-mono);
}

/* Columns give way as the panel narrows, so nothing scrolls sideways. */
@container graph (max-width: 640px) {
	.hash {
		display: none;
	}
}

@container graph (max-width: 520px) {
	.author {
		display: none;
	}
}

@container graph (max-width: 300px) {
	.age {
		display: none;
	}
}
</style>
