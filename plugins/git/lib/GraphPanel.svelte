<script lang="ts">
import type { LogScope } from "@yaa/contracts/git";
import type { CheckoutContext } from "@yaa/plugin-api/ui";
import { Button } from "@yaa/ui";
import { untrack } from "svelte";
import CommitCard from "./CommitCard.svelte";
import GraphBar from "./GraphBar.svelte";
import GraphDetail from "./GraphDetail.svelte";
import GraphLegend from "./GraphLegend.svelte";
import GraphRowView from "./GraphRowView.svelte";
import { lanesShown } from "./graph-lanes.ts";
import { createGraphPanel } from "./graph-panel.svelte.ts";

let {
	panel,
	defaultScope = "branch",
}: { panel: CheckoutContext; defaultScope?: LogScope } = $props();
const graph = createGraphPanel(
	untrack(() => panel),
	untrack(() => defaultScope),
);
let width = $state(0);
const shown = $derived(lanesShown(graph.lanes, width));
const carded = $derived.by(() => {
	const at = graph.card.shown;
	const commit = graph.entries.find(({ hash }) => hash === at?.hash)?.commit;
	return at && commit ? { at, commit } : undefined;
});
</script>

<section
	class="graph"
	aria-label="Commit graph"
	bind:clientWidth={width}
	{@attach graph.repo.attachView}
>
	<GraphBar {graph} />
	<!-- The card sits beside a row, so it closes when the rows move. -->
	<div class="commits" onscroll={graph.card.close} {@attach graph.attachList}>
		<ul>
			{#each graph.entries as entry, index (entry.hash)}
				{@const row = graph.rows[index]}
				{#if row}
					<li class={{ folded: graph.unfolded !== entry.hash }}>
						<GraphRowView {graph} {entry} {row} {shown} />
						{#if graph.unfolded === entry.hash}
							<GraphDetail {graph} hash={entry.hash} {row} {shown} />
						{/if}
					</li>
				{/if}
			{/each}
		</ul>
		{#if graph.more}
			<div class="more">
				<Button onclick={graph.showMore}>Show older commits</Button>
			</div>
		{/if}
		{#if graph.loaded && graph.entries.length === 0}
			<p class="note">No commits yet.</p>
		{/if}
	</div>
	{#if graph.problem}
		<p class="note problem" role="alert">{graph.problem}</p>
	{/if}
	<GraphLegend />
	{#if carded}
		{#key carded.at}
			<CommitCard {graph} commit={carded.commit} at={carded.at} />
		{/key}
	{/if}
</section>

<style>
.graph {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	/* The rows drop their columns by the panel's width. */
	container: graph / inline-size;
}

.commits {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
}

/* Rows out of sight are not drawn, so a long history stays quick. */
.folded {
	contain-intrinsic-height: auto var(--spacing-control);
	content-visibility: auto;
}

.more {
	display: flex;
	justify-content: center;
	padding: var(--spacing-2);
}

.note {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

.problem {
	max-height: 30%;
	overflow: auto;
	color: var(--color-state-error);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
</style>
