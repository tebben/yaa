<script lang="ts">
import { Button } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// Without the `yaa` server the agent has no review tools and cannot write
// findings: says so, and offers to switch it on (docs/spec/14-review.md).
let { panel, tools }: { panel: ReviewPanelController; tools: boolean } =
	$props();
</script>

{#if !tools}
	<div class="tools" role="alert">
		<p>yaa's tools are off here, so the agent cannot write findings.</p>
		<Button onclick={panel.switchToolsOn}>Switch on for this worktree</Button>
	</div>
{/if}

<style>
.tools {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: var(--spacing-1_5);
	color: var(--color-state-attention);
	font-size: var(--text-xs);
}
.tools :global(button) {
	width: auto;
}
</style>
