<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import Pencil from "@lucide/svelte/icons/pencil";
import User from "@lucide/svelte/icons/user";
import { Button, Icon, LabelChip, Markdown, VisibilityChip } from "@yaa/ui";
import IssueDraftOutcome from "./IssueDraftOutcome.svelte";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// An issue the agent drafted (docs/spec/05-agents-chat.md, Issue drafts):
// while it waits, the draft with what creates, edits or discards it; once
// decided or replaced, one line saying so.
let {
	item,
	view,
}: {
	item: Extract<TranscriptItem, { kind: "issueDraft" }>;
	view: TranscriptView;
} = $props();

const draft = $derived(item.draft);
const facts = $derived(
	Object.entries(draft.fields).map(([name, value]) => `${name}: ${value}`),
);
const creating = $derived(view.creatingDraft(item.key));
const failure = $derived(view.draftFailure(item.key));
</script>

{#if item.outcome === undefined}
	<section class="card" aria-label="Issue draft">
		<header>
			<span class="mark"><Icon icon={CircleDot} class="size-3.5" /></span>
			<span class="name"
				>Issue draft{item.of > 1 ? ` ${item.number} of ${item.of}` : ""}</span
			>
			<span class="chips">
				<span
					class="chip"
					title={`${draft.tracker.name} · ${draft.tracker.repo}`}
					>{draft.tracker.name} · {draft.tracker.repo}</span
				>
				<VisibilityChip visibility={draft.tracker.visibility} />
			</span>
		</header>
		<div class="body">
			<h3>{draft.title}</h3>
			<div class="prose"><Markdown text={draft.body} /></div>
			{#if draft.labels.length > 0 || draft.assignee !== null}
				<div class="labels">
					{#each draft.labels as name (name)}
						<LabelChip {name} />
					{/each}
					{#if draft.assignee !== null}
						<span class="assignee"
							><Icon icon={User} class="size-3" />{draft.assignee}</span
						>
					{/if}
				</div>
			{/if}
			{#if facts.length > 0}
				<p class="facts">{facts.join(" · ")}</p>
			{/if}
			{#if failure !== undefined}
				<p class="failure" role="alert">{failure}</p>
			{/if}
		</div>
		<footer>
			<Button variant="ghost" onclick={() => view.editDraft(draft)}
				><Icon icon={Pencil} class="size-3.5" />Edit</Button
			>
			<Button
				variant="ghost"
				disabled={creating}
				onclick={() => view.discardDraft(draft)}
				>Discard</Button
			>
			<span class="create">
				<Button
					disabled={creating}
					onclick={() => view.createDraft(item.key, draft, true)}
					>Create and start worktree</Button
				>
				<Button
					variant="primary"
					disabled={creating}
					onclick={() => view.createDraft(item.key, draft, false)}
					>{failure === undefined ? "Create" : "Try again"}</Button
				>
			</span>
		</footer>
	</section>
{:else}
	<IssueDraftOutcome title={draft.title} outcome={item.outcome} {view} />
{/if}

<style>
.card {
	overflow: hidden;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-raised);
	box-shadow: 0 0 0 1px var(--color-focus);
}

header,
footer {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-2) var(--spacing-3);
}

header {
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

footer {
	flex-wrap: wrap;
	border-top: 1px solid var(--color-border);
}

.mark {
	display: flex;
	flex: none;
	color: var(--color-accent);
}

.name {
	flex: none;
}

/* The tracker's chip gives way first, cut short, so the header stays one
   line in a narrow chat. */
.chips {
	display: flex;
	min-width: 0;
	align-items: center;
	gap: var(--spacing-1_5);
	margin-left: auto;
}

.create {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
	margin-left: auto;
}

.chip {
	min-width: 0;
	height: var(--spacing-control);
	overflow: hidden;
	padding: 0 var(--spacing-2);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	line-height: calc(var(--spacing-control) - 2px);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.body {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-2) var(--spacing-3);
}

h3 {
	color: var(--color-text);
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}

/* The body as a preview: small, its headings no bigger than its text. */
.prose {
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}

.prose :global(:is(h1, h2, h3, h4, h5, h6)) {
	color: var(--color-text);
	font-size: var(--text-sm);
}

.prose :global(.yaa-prose > * + *) {
	margin-top: var(--spacing-1_5);
}

.labels {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-1_5);
}

.assignee {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}

.facts {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

.failure {
	color: var(--color-state-error);
	white-space: pre-wrap;
}
</style>
