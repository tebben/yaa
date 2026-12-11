<script lang="ts">
import { type Annotation, authorName } from "@yaa/contracts/annotations";
import { Button, Markdown, TextArea } from "@yaa/ui";
import CardActions from "./CardActions.svelte";
import DraftBox from "./DraftBox.svelte";
import FindingEvidence from "./FindingEvidence.svelte";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// A selected row unfolded: who wrote it, the body, the lines or the
// suggested change, the thread, and under them the note and what can be done.
let {
	panel,
	annotation,
}: { panel: ReviewPanelController; annotation: Annotation } = $props();
const lines = $derived(
	annotation.anchor.scope === "lines" ? annotation.anchor.snippet.lines : [],
);
const agreed = $derived(annotation.finding?.agreedBy ?? []);
</script>

<!-- The card opens under its row, which may be at the list's edge. -->
<div
	class="card"
	{@attach (card) => card.parentElement?.scrollIntoView({ block: "nearest" })}
>
	<p class="meta">
		{#if annotation.number !== undefined}
			<span class="mono">#{annotation.number}</span> ·
		{/if}
		{authorName(annotation.author)}
		{#if agreed.length > 0}
			· <span class="added">agreed by {agreed.join(", ")}</span>
		{/if}
		{#if annotation.stale}
			· <span class="stale">its lines changed since</span>
		{/if}
		{#if annotation.pick === "suggested"}
			· suggested to publish
		{/if}
		{#if annotation.published?.url}
			·
			<a href={annotation.published.url} target="_blank" rel="noreferrer">
				on the host
			</a>
		{/if}
	</p>
	{#if panel.editing === annotation.id}
		<TextArea aria-label="Annotation" bind:value={panel.editText} />
		<div class="buttons">
			<Button onclick={panel.cancelEdit}>Cancel</Button>
			<Button variant="primary" onclick={panel.saveEdit}>Save</Button>
		</div>
	{:else}
		<div class="body"><Markdown text={annotation.text} /></div>
	{/if}
	{#if annotation.finding?.suggestion !== undefined}
		<pre
			class="diff"
		>{#each lines as line, index (index)}<span class="removed">- {line}
</span>{/each}{#each annotation.finding.suggestion.split("\n") as line, index (index)}<span
					class="added">+ {line}
</span>{/each}</pre>
	{:else if lines.length > 0}
		<pre class="lines">{lines.join("\n")}</pre>
	{/if}
	{#if annotation.finding?.evidence}
		<FindingEvidence evidence={annotation.finding.evidence} />
	{/if}
	{#if annotation.reason}
		<p class="reason">Dismissed: {annotation.reason}</p>
	{/if}
	{#if annotation.replies.length > 0}
		<ol class="thread">
			{#each annotation.replies as reply (reply.id)}
				<li class={reply.author.kind === "you" ? "bubble-you" : "bubble-reply"}>
					{#if reply.author.kind !== "you"}
						<span class="who">{authorName(reply.author)}</span>
					{/if}
					<Markdown text={reply.text} />
				</li>
			{/each}
		</ol>
	{/if}
	{#if annotation.draft}
		<DraftBox {panel} {annotation} />
	{/if}
	{#if panel.deleting === annotation.id}
		<div class="buttons question">
			<span>Delete this annotation?</span>
			<Button onclick={panel.cancelDelete}>Keep</Button>
			<Button variant="primary" onclick={() => panel.remove(annotation.id)}>
				Delete
			</Button>
		</div>
	{:else}
		<CardActions {panel} {annotation} />
	{/if}
</div>

<style>
.card {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding: var(--spacing-2_5) var(--spacing-3) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}

.meta {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	line-height: var(--leading-tight);
}

.mono {
	font-family: var(--font-mono);
}

.stale {
	color: var(--color-state-error);
}

.body {
	color: var(--color-text);
	font-size: var(--text-sm);
}

.body :global(.yaa-prose > * + *),
.thread :global(.yaa-prose > * + *) {
	margin-top: var(--spacing-2);
}

pre {
	overflow: auto;
	padding: var(--spacing-2) var(--spacing-2_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-chrome);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}

.removed {
	color: var(--color-state-error);
}

.added {
	color: var(--color-state-done);
}

.reason {
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

.thread {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding-top: var(--spacing-2);
	border-top: 1px solid var(--color-border);
	font-size: var(--text-sm);
}

.bubble-you {
	width: fit-content;
	max-width: 88%;
	margin-left: auto;
	padding: var(--spacing-2) var(--spacing-3);
	border-radius: var(--radius-bubble);
	border-bottom-right-radius: var(--radius-control);
	background: var(--color-selection);
	color: var(--color-text);
}

.bubble-reply {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-2) var(--spacing-2_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-surface);
	color: var(--color-text);
}

.who {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
}

.buttons {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: flex-end;
	gap: var(--spacing-1_5);
}

.question span {
	flex: 1;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
</style>
