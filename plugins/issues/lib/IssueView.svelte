<script lang="ts">
import CircleCheck from "@lucide/svelte/icons/circle-check";
import CircleDot from "@lucide/svelte/icons/circle-dot";
import ExternalLink from "@lucide/svelte/icons/external-link";
import Pencil from "@lucide/svelte/icons/pencil";
import {
	CommentBox,
	IconButton,
	IssueAbsence,
	IssueBody,
	IssueFoot,
} from "@yaa/ui";
import { navScroll } from "@yaa/ui/focus";
import type { Snippet } from "svelte";
import IssueEditor from "./IssueEditor.svelte";
import IssueFacts from "./IssueFacts.svelte";
import IssueHeader from "./IssueHeader.svelte";
import type { Issue } from "./issue.svelte.ts";

// An issue to read and work on, in the worktree's panel or the overview's
// modal: the summary, who has it and its labels, what it says and its
// comments with a box for one more, and a foot with the view's own primary
// action before close, edit and open in the browser.
let {
	issue,
	primary,
	keys,
	onclose,
}: {
	issue: Issue;
	primary: Snippet;
	keys: (command: string) => readonly string[];
	onclose?: (() => void) | undefined;
} = $props();
const detail = $derived(issue.issue);
const absence = $derived(issue.absence);
</script>

<section class="issue" aria-label="Issue">
	{#if detail}
		<IssueHeader issue={detail} closed={issue.closed} {onclose} />
		<IssueFacts {issue} {detail} />
		<div class="body" {@attach navScroll}>
			{#if issue.editing}
				<IssueEditor {issue} />
			{:else}
				<IssueBody
					description={detail.description}
					comments={detail.comments}
				/>
				<CommentBox
					bind:value={() => issue.comment, (text) => (issue.comment = text)}
					busy={issue.busy}
					onpost={issue.postComment}
				/>
			{/if}
		</div>
		<IssueFoot {primary} problem={issue.problem}>
			<IconButton
				icon={issue.closed ? CircleDot : CircleCheck}
				label={issue.closed ? "Reopen the issue" : "Close the issue"}
				shortcut={keys("issues.issue.toggle")}
				disabled={issue.busy}
				onclick={issue.toggle}
			/>
			<IconButton
				icon={Pencil}
				label="Edit the title and description"
				disabled={issue.editing}
				onclick={issue.startEdit}
			/>
			<IconButton
				icon={ExternalLink}
				label="Open in the browser"
				shortcut={keys("issues.issue.open")}
				onclick={issue.open}
			/>
		</IssueFoot>
	{:else if absence?.kind === "loading"}
		<p class="note">Reading the issue…</p>
	{:else if absence}
		<IssueAbsence {absence} onsignin={issue.signIn} />
	{/if}
</section>

<style>
.issue {
	display: flex;
	flex: 1;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-4);
	min-height: 0;
	padding: var(--spacing-3);
	overflow: hidden auto;
	font-size: var(--text-sm);
}

.body:focus {
	outline: none;
}
.note {
	padding: var(--spacing-3);
	color: var(--color-text-muted);
}
</style>
