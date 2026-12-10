<script lang="ts">
import CircleCheck from "@lucide/svelte/icons/circle-check";
import CircleDot from "@lucide/svelte/icons/circle-dot";
import Copy from "@lucide/svelte/icons/copy";
import ExternalLink from "@lucide/svelte/icons/external-link";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import { Icon, IconButton } from "@yaa/ui";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

type DraftItem = Extract<TranscriptItem, { kind: "issueDraft" }>;

// What became of an issue draft, in one line: the issue it created, or that
// it was discarded or replaced.
let {
	title,
	outcome,
	view,
}: {
	title: string;
	outcome: NonNullable<DraftItem["outcome"]>;
	view: TranscriptView;
} = $props();
</script>

{#if outcome.kind === "created"}
	{@const { key, url } = outcome}
	<p class="folded">
		<span class="done"><Icon icon={CircleCheck} class="size-3.5" /></span>
		Created <span class="key">{issueLabel(key)}</span>
		<span class="title">{outcome.title}</span>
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
		{outcome.kind === "replaced" ? "Draft replaced" : "Discarded"}
		<span class="title">{title}</span>
	</p>
{/if}

<style>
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
