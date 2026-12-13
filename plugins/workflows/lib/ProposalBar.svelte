<script lang="ts">
import { Sparkles } from "@lucide/svelte";
import { Button } from "@yaa/ui";
import type { Proposal } from "./editor.svelte.ts";

// The change the workflow model drafted, in words, to keep or drop.
let {
	proposal,
	onkeep,
	ondrop,
}: { proposal: Proposal; onkeep: () => void; ondrop: () => void } = $props();
const parts = $derived(
	[
		proposal.change.added.length > 0
			? `adds ${proposal.change.added.join(", ")}`
			: "",
		proposal.change.changed.length > 0
			? `changes ${proposal.change.changed.join(", ")}`
			: "",
		proposal.change.removed.length > 0
			? `removes ${proposal.change.removed.join(", ")}`
			: "",
		proposal.change.workflow ? "changes its inputs, stages or triggers" : "",
	].filter((part) => part !== ""),
);
</script>

<div class="proposal" role="status">
	<Sparkles size={14} />
	<span class="text">
		The drafted change
		{parts.length > 0 ? parts.join("; ") : "changes nothing"}.
	</span>
	<Button onclick={ondrop}>Drop</Button>
	<Button variant="primary" onclick={onkeep}>Keep</Button>
</div>

<style>
.proposal {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-1_5) var(--spacing-3) var(--spacing-1_5)
		var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-accent-soft);
	color: var(--color-text);
	font-size: var(--text-sm);
}
.text {
	flex: 1;
	min-width: 0;
}
</style>
