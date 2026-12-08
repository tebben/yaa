<script lang="ts">
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import { Button, IconButton } from "@yaa/ui";
import { age } from "./commit-text.ts";
import type { GraphPanelController } from "./graph-panel.svelte.ts";

// Which commits the graph shows, how fresh the remotes are, and fetching.
let { graph }: { graph: GraphPanelController } = $props();
const state = $derived(graph.repo.state);
const fetched = $derived.by(() => {
	if (state?.publishRemote == null) return "No remote";
	if (state.fetchedAt === null) return "Not fetched yet";
	const since = age(state.fetchedAt, Math.max(graph.now, state.fetchedAt));
	return since === "now" ? "Fetched just now" : `Fetched ${since} ago`;
});
</script>

<div class="bar">
	<Button
		title={`Which commits show (${graph.keysFor("git.graph.scope").join(", ")})`}
		onclick={graph.toggleScope}
	>
		{graph.scope === "all" ? "All branches" : "This branch"}
	</Button>
	<span class="fetched">
		{graph.repo.task ? "Talking to the remote…" : fetched}
	</span>
	<IconButton
		size="row"
		icon={RefreshCw}
		label="Fetch"
		shortcut={graph.keysFor("git.graph.fetch")}
		disabled={graph.repo.busy || state?.publishRemote == null}
		spinning={graph.repo.task?.kind === "fetch"}
		onclick={() => void graph.repo.run({ kind: "fetch" })}
	/>
</div>

<style>
.bar {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}

.fetched {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: right;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
