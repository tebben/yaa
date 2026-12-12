<script lang="ts">
import type { FooterItemProps } from "@yaa/plugin-api/ui";
import { IssueChip } from "@yaa/ui";
import { untrack } from "svelte";

// The issue the worktree was started from, in the footer, for every tracker:
// a click shows the panel its connector names for the issue (`issuePanels`)
// full screen, whether that is this plugin's or another's.
let { item }: FooterItemProps = $props();
const context = untrack(() => item);
const issue = context.worktree.issue;

const open = async () => {
	const connectors = await context.connectors.list();
	const panel = connectors.find(({ id }) => id === issue?.tracker)?.issuePanels
		?.worktree;
	if (panel !== undefined) context.peekPanel(panel);
};
</script>

{#if issue}
	<IssueChip {issue} onopen={() => void open()} />
{/if}
