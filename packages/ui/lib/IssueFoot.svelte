<script lang="ts">
import type { Snippet } from "svelte";

// The foot of an issue's view, as the pull request panel's: one primary
// button across, the other actions as icon buttons after it, and the last
// problem above them.
let {
	primary,
	children,
	problem,
}: { primary: Snippet; children: Snippet; problem: string | undefined } =
	$props();
</script>

<div class="foot">
	{#if problem}
		<p class="problem" role="alert">{problem}</p>
	{/if}
	<div class="buttons">
		<span class="grow">{@render primary()}</span>
		{@render children()}
	</div>
</div>

<style>
.foot {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
.buttons {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
}
.grow {
	display: flex;
	flex: 1;
	min-width: 0;
	margin-right: var(--spacing-1);
}
.grow :global(button) {
	flex: 1;
	min-width: 0;
}
.problem {
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
