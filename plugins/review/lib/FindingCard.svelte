<script lang="ts">
import Ellipsis from "@lucide/svelte/icons/ellipsis";
import { type Annotation, authorName } from "@yaa/contracts/annotations";
import { axisTitle, placeLabel } from "@yaa/contracts/review-report";
import { Button, Markdown, Menu, TextArea } from "@yaa/ui";
import DraftBox from "./DraftBox.svelte";
import FindingEvidence from "./FindingEvidence.svelte";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// A selected row unfolded: who and where, the body, the lines or the
// suggested change, the thread, the reply field and what can be done.
let {
	panel,
	annotation,
}: { panel: ReviewPanelController; annotation: Annotation } = $props();
let menu = $state(false);
const own = $derived(annotation.author.kind === "you");
const reviewer = $derived(annotation.author.kind === "reviewer");
const open = $derived(annotation.state === "open");
const lines = $derived(
	annotation.anchor.scope === "lines" ? annotation.anchor.snippet.lines : [],
);
const items = $derived([
	{
		value: "resolve",
		label: annotation.state === "resolved" ? "Reopen" : "Resolve",
	},
	{
		value: "pick",
		label: annotation.pick === "yes" ? "Unpick" : "Pick to publish",
	},
	...(own
		? [
				{ value: "edit", label: "Edit" },
				{ value: "delete", label: "Delete" },
			]
		: []),
	{ value: "copy", label: "Copy" },
]);
const choose = (value: string) => {
	menu = false;
	if (value === "resolve") panel.resolve(annotation);
	else if (value === "pick") panel.togglePick(annotation);
	else if (value === "edit") panel.edit(annotation);
	else if (value === "delete") panel.dismiss(annotation);
	else if (value === "copy") panel.copy(annotation);
};
</script>

<div class="card">
	<p class="meta">
		{authorName(annotation.author)}
		{#if annotation.finding}
			· {axisTitle[annotation.finding.axis]}
			{#if annotation.finding.agreedBy &&
				annotation.finding.agreedBy.length > 0}
				·
				<span class="added">
					agreed by {annotation.finding.agreedBy.join(", ")}
				</span>
			{/if}
		{/if}
		· <span class="mono">{placeLabel(annotation)}</span>
		{#if annotation.stale}
			· <span class="stale">changed since</span>
		{/if}
		{#if panel.isQueued(annotation.id)}
			· <span class="queued">queued</span>
		{/if}
		{#if annotation.state === "sent"}
			· sent to fix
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
		<TextArea
			aria-label={reviewer ? "Reply on the host" : "Ask the agent"}
			placeholder={reviewer
				? "Reply on the host"
				: "Ask the agent, or say why you dismiss it"}
			bind:value={panel.reply}
			onkeydown={(event) => {
				if (event.key === "Enter" && !event.shiftKey) {
					event.preventDefault();
					panel.ask();
				}
			}}
			{@attach panel.attachReply}
		/>
		<div class="buttons">
			{#if open}
				<Button onclick={() => panel.fix(annotation)}>Fix</Button>
			{/if}
			{#if open && reviewer && !annotation.draft}
				<Button onclick={() => panel.draftReplies([annotation.id])}>
					Draft reply
				</Button>
			{/if}
			{#if open && annotation.finding?.suggestion !== undefined}
				<Button onclick={() => panel.apply(annotation)}>Apply</Button>
			{/if}
			{#if !own && (open || annotation.state === "dismissed")}
				<Button onclick={() => panel.dismiss(annotation)}>
					{annotation.state === "dismissed" ? "Undismiss" : "Dismiss"}
				</Button>
			{/if}
			<Menu
				icon={Ellipsis}
				label="More"
				{items}
				value=""
				open={menu}
				onopenchange={(next) => (menu = next)}
				onselect={choose}
				side="bottom"
				align="end"
			/>
		</div>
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

.queued {
	color: var(--color-state-running);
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
