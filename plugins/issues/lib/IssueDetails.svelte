<script lang="ts">
import GitBranch from "@lucide/svelte/icons/git-branch";
import Plus from "@lucide/svelte/icons/plus";
import { type IssueSummary, issueLabel } from "@yaa/contracts/issue-tracker";
import type { ProjectPanelContext } from "@yaa/plugin-api/ui";
import { Button, Icon, Modal } from "@yaa/ui";
import { onDestroy, untrack } from "svelte";
import IssueView from "./IssueView.svelte";
import { createIssue } from "./issue.svelte.ts";

// An issue of the overview, read in a modal over the list, with starting or
// opening its worktree as the primary action. Esc closes it and gives focus
// back to the row (docs/spec/04-connectors.md).
let {
	panel,
	issueKey,
	worktree,
	onact,
	onclose,
}: {
	panel: ProjectPanelContext;
	issueKey: string;
	worktree: { branch: string } | undefined;
	onact: (issue: IssueSummary) => void;
	onclose: () => void;
} = $props();
const issue = untrack(() => createIssue(panel, panel.project.id, issueKey));
onDestroy(issue.dispose);
// The app's keys do not reach into a modal, so none are shown.
const keys = () => [];
</script>

{#snippet primary()}
	<Button
		variant="primary"
		onclick={() => {
			if (issue.issue) onact(issue.issue);
		}}
	>
		<Icon icon={worktree ? GitBranch : Plus} class="size-3.5" />
		<span class="words"
			>{worktree ? `Open ${worktree.branch}` : "New worktree"}</span
		>
	</Button>
{/snippet}

<Modal label={`Issue ${issueLabel(issueKey)}`} size="medium" {onclose}>
	<IssueView {issue} {primary} {keys} {onclose} />
</Modal>

<style>
.words {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
