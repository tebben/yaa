<script lang="ts">
import CircleCheck from "@lucide/svelte/icons/circle-check";
import CircleDot from "@lucide/svelte/icons/circle-dot";
import Copy from "@lucide/svelte/icons/copy";
import ExternalLink from "@lucide/svelte/icons/external-link";
import Pencil from "@lucide/svelte/icons/pencil";
import User from "@lucide/svelte/icons/user";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import {
	Button,
	Icon,
	IconButton,
	LabelChip,
	Markdown,
	VisibilityChip,
} from "@yaa/ui";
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
{:else if item.outcome.kind === "created"}
	{@const { key, url, title } = item.outcome}
	<p class="folded">
		<span class="done"><Icon icon={CircleCheck} class="size-3.5" /></span>
		Created <span class="key">{issueLabel(key)}</span>
		<span class="title">{title}</span>
		<span class="actions">
			<IconButton
				icon={Copy}
				label="Copy link"
				onclick={() => view.copyText(url)}
			/>
			<a
				href={url}
				target="_blank"
				rel="noreferrer"
				aria-label="Open"
				title="Open"
				><Icon icon={ExternalLink} class="size-3.5" /></a
			>
		</span>
	</p>
{:else}
	<p class="folded set-aside">
		<Icon icon={CircleDot} class="size-3.5" />
		{item.outcome.kind === "replaced" ? "Draft replaced" : "Discarded"}
		<span class="title">{draft.title}</span>
	</p>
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

.folded {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	min-height: var(--spacing-row);
	padding: var(--spacing-1) var(--spacing-1) var(--spacing-1) var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

/* A draft that went no further is set aside, not done. */
.set-aside {
	padding-right: var(--spacing-3);
	border-style: dashed;
	font-size: var(--text-xs);
}

.done {
	display: flex;
	color: var(--color-state-done);
}

.key {
	flex: none;
	color: var(--color-accent);
	font-family: var(--font-mono);
}

.title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-soft);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.actions {
	display: flex;
	flex: none;
	align-items: center;
	margin-left: auto;
}

.actions a {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	border-radius: var(--radius-control);
	color: var(--color-text-muted);
	outline-color: var(--color-focus);
}

.actions a:hover {
	background: var(--color-hover);
	color: var(--color-text);
}
</style>
