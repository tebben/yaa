<script lang="ts">
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import { Icon } from "@yaa/ui";
import LeadButton from "./LeadButton.svelte";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";

// Before the branch has commits beyond its target: nothing to propose yet,
// and what to do first.
let { pr }: { pr: PullRequestPanel } = $props();
</script>

<div class="empty">
	<span class="mark"><Icon icon={GitPullRequest} class="size-4" /></span>
	<b>Nothing to propose yet</b>
	<p>
		{pr.branch} has no commits beyond {pr.target}.
		{#if pr.uncommitted > 0}
			Commit the
			{pr.uncommitted === 1
				? "changed file"
				: `${pr.uncommitted} changed files`}
			first.
		{/if}
	</p>
</div>
{#if pr.lead}
	<div class="foot"><LeadButton {pr} /></div>
{/if}

<style>
.empty {
	display: flex;
	flex: 1;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: var(--spacing-2);
	padding: var(--spacing-4);
	text-align: center;
}
.empty p {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.mark {
	display: flex;
	align-items: center;
	justify-content: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
b {
	font-weight: var(--font-weight-medium);
}
.foot {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
</style>
