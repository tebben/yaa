<script lang="ts">
import type { FooterItemProps } from "@yaa/plugin-api/ui";
import { IssueChip } from "@yaa/ui";
import { untrack } from "svelte";

// The issue the worktree was started from, in the footer; a click opens the
// issue's panel.
let { item }: FooterItemProps = $props();
const context = untrack(() => item);
const issue = context.worktree.issue;
</script>

{#if issue}
	<IssueChip {issue} onopen={() => context.showPanel("issues.issue")} />
{/if}
