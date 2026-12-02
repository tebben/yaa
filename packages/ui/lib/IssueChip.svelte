<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import { type IssueRef, issueLabel } from "@yaa/contracts/issue-tracker";
import Icon from "./Icon.svelte";
import TooltipButton from "./TooltipButton.svelte";

// The issue a worktree was started from, in the footer: its key, and its
// title on resting the pointer on it. A click opens the issue's panel.
let { issue, onopen }: { issue: IssueRef; onopen: () => void } = $props();
</script>

{#snippet detail()}
	<p class="title">{issue.title}</p>
{/snippet}

<span class="chip">
	<TooltipButton
		label={`Issue ${issueLabel(issue.key)}`}
		shortcut={undefined}
		side="top"
		{detail}
		onclick={onopen}
	>
		<Icon icon={CircleDot} class="size-3" />
		<span class="key">{issueLabel(issue.key)}</span>
	</TooltipButton>
</span>

<style>
.chip {
	display: flex;
	flex-shrink: 0;
}
.chip :global(button) {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	outline-color: var(--color-focus);
}
.key {
	font-family: var(--font-mono);
}
.title {
	color: var(--color-text);
}
</style>
