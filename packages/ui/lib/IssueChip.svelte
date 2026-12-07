<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import { type IssueRef, issueLabel } from "@yaa/contracts/issue-tracker";
import Icon from "./Icon.svelte";
import TooltipButton from "./TooltipButton.svelte";

// The issue a worktree was started from, in the footer: its key and the
// start of its title, all of it on resting the pointer on it. A click opens
// the issue's panel.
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
		<Icon icon={CircleDot} />
		{issueLabel(issue.key)}
		<span class="cut">{issue.title}</span>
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
	gap: var(--spacing-1);
	outline-color: var(--color-focus);
}
.cut {
	max-width: 14rem;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.title {
	color: var(--color-text);
}
</style>
