<script lang="ts">
import Copy from "@lucide/svelte/icons/copy";
import ExternalLink from "@lucide/svelte/icons/external-link";
import type { LogCommit } from "@yaa/contracts/git";
import { Button, Icon } from "@yaa/ui";
import type { Attachment } from "svelte/attachments";
import CommitFacts from "./CommitFacts.svelte";
import type { GraphPanelController } from "./graph-panel.svelte.ts";
import type { CardAt } from "./hover-card.svelte.ts";

// More about the commit pointed at, below its row or above it, whichever has
// the room.
let {
	graph,
	commit,
	at,
}: { graph: GraphPanelController; commit: LogCommit; at: CardAt } = $props();
const details = $derived(graph.details.get(commit.hash));
const page = $derived(graph.page(commit.hash));

// Fixed to the window, so the panel's edges do not cut it off.
const place: Attachment<HTMLElement> = (card) => {
	const { row } = at;
	const below = window.innerHeight - row.bottom;
	const up = below < card.offsetHeight && row.top > below;
	card.style.top = up
		? `${Math.max(row.top - card.offsetHeight, 0)}px`
		: `${row.bottom}px`;
	const right = window.innerWidth - card.offsetWidth;
	card.style.left = `${Math.max(Math.min(row.left + row.width / 4, right), 0)}px`;
};
</script>

<div
	class="card"
	role="tooltip"
	{@attach place}
	onpointerenter={graph.card.hold}
	onpointerleave={graph.card.leave}
>
	<strong>{commit.subject}</strong>
	{#if details?.body}
		<p class="body">{details.body}</p>
	{/if}
	<CommitFacts {commit} {details} now={graph.now} />
	<div class="foot">
		<span class="hash">{commit.hash.slice(0, 7)}</span>
		<Button onclick={() => graph.copy(commit.hash)}>
			<Icon icon={Copy} class="size-3.5" />
			Copy hash
		</Button>
		{#if page}
			<!-- The app opens a web link in the browser. -->
			<a href={page.url} target="_blank" rel="noreferrer">
				<Icon icon={ExternalLink} class="size-3.5" />
				Open on {page.host}
			</a>
		{/if}
	</div>
</div>

<style>
.card {
	position: fixed;
	z-index: 50;
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	width: min(28rem, 100vw);
	padding: var(--spacing-3);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-overlay);
	box-shadow: var(--shadow-overlay);
	font-size: var(--text-sm);
	overflow-wrap: anywhere;
}

strong {
	font-weight: var(--font-weight-medium);
}

.body {
	display: -webkit-box;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	white-space: pre-wrap;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 8;
	line-clamp: 8;
}

.foot {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	padding-top: var(--spacing-2);
	border-top: 1px solid var(--color-border-strong);
}

.hash {
	flex: 1;
	font-family: var(--font-mono);
}

a {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-control);
	padding: 0 var(--spacing-2_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	outline-color: var(--color-focus);
}

a:hover {
	background: var(--color-selection);
}
</style>
