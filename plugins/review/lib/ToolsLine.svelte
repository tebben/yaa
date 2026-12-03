<script lang="ts">
import type { YaaServerState } from "@yaa/contracts/agent-context";
import { Button } from "@yaa/ui";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// Without the `yaa` server the agent has no review tools and cannot write
// findings: says so, and offers to switch it on (docs/spec/14-review.md).
let { panel, tools }: { panel: ReviewPanelController; tools: YaaServerState } =
	$props();
</script>

{#if tools !== "on"}
	<div class="tools" role="alert">
		<p>
			{tools === "setting"
				? "Agents do not get yaa's tools, so this one cannot write findings."
				: "yaa's tools are switched off here, so the agent cannot write findings."}
		</p>
		{#if tools === "setting"}
			<Button onclick={panel.openAgentSettings}>Open settings</Button>
		{:else}
			<Button onclick={panel.switchToolsOn}>Switch on for this worktree</Button>
		{/if}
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
