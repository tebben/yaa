<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import type { FooterItemProps } from "@yaa/plugin-api/ui";
import { Icon, TooltipButton } from "@yaa/ui";
import { untrack } from "svelte";

// The issue the worktree was started from, in the footer: its key, and its
// title on resting the pointer on it. A click opens the issue's panel.
let { item }: FooterItemProps = $props();
const context = untrack(() => item);
const issue = context.worktree.issue;
</script>

{#snippet detail()}
	<p class="title">{issue?.title}</p>
{/snippet}

{#if issue}
	<span class="chip">
		<TooltipButton
			label={`Issue ${issueLabel(issue.key)}`}
			shortcut={undefined}
			side="top"
			{detail}
			onclick={() => context.showPanel("issues.issue")}
		>
			<Icon icon={CircleDot} class="size-3" />
			<span class="key">{issueLabel(issue.key)}</span>
		</TooltipButton>
	</span>
{/if}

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
