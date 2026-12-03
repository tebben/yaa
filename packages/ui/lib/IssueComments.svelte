<script lang="ts">
import type { IssueComment } from "@yaa/contracts/issue-tracker";
import { ago } from "./issue-lists.ts";
import Markdown from "./markdown/Markdown.svelte";

// An issue's comments, oldest first, each by who wrote it and how long ago.
let { comments }: { comments: readonly IssueComment[] } = $props();
const now = Date.now();
</script>

{#if comments.length > 0}
	<ol class="comments" aria-label="Comments">
		{#each comments as comment (comment.id)}
			<li>
				<p class="by">
					<strong>{comment.author}</strong>
					<span>{ago(comment.createdAt, now)}</span>
				</p>
				<Markdown text={comment.body} />
			</li>
		{/each}
	</ol>
{/if}

<style>
.comments {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding-top: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
li {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}
.by {
	display: flex;
	gap: var(--spacing-2);
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}
.by strong {
	color: var(--color-text-soft);
	font-weight: var(--font-weight-medium);
}
</style>
