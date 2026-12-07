<script lang="ts">
import type { IssueComment } from "@yaa/contracts/issue-tracker";
import IssueComments from "./IssueComments.svelte";
import Markdown from "./markdown/Markdown.svelte";

// What an issue says: its description in markdown, then its comments.
let {
	description,
	comments,
}: { description: string; comments: readonly IssueComment[] } = $props();
</script>

{#if description.trim() !== ""}
	<Markdown text={description} />
{:else}
	<p class="muted">No description.</p>
{/if}
<IssueComments {comments} />

<style>
.muted {
	color: var(--color-text-muted);
}
</style>
