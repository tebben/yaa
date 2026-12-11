<script lang="ts">
import { promptParts } from "@yaa/contracts/prompt-parts";
import type { Attachment } from "svelte/attachments";
import AttachmentChip from "./AttachmentChip.svelte";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What the user sent.
let {
	itemKey,
	text,
	attachments,
	steered,
	view,
}: {
	itemKey: number;
	text: string;
	// Sent into a turn that was running.
	steered: boolean;
	attachments: Extract<TranscriptItem, { kind: "prompt" }>["attachments"];
	view: TranscriptView;
} = $props();

const expanded = $derived(view.isOpen(itemKey, false));
let overflows = $state(false);
// The text with each attachment where it was written.
const parts = $derived(promptParts(text, attachments));

const measureBody: Attachment<HTMLElement> = (node) => {
	void parts;
	const paragraph = node.firstElementChild;
	if (!(paragraph instanceof HTMLElement)) {
		overflows = false;
		return;
	}
	const update = () => {
		const line = Number.parseFloat(getComputedStyle(paragraph).lineHeight);
		if (!Number.isFinite(line) || line <= 0) return;
		overflows = paragraph.scrollHeight > line * 7 + 2;
	};
	update();
	const observer = new ResizeObserver(update);
	observer.observe(node);
	observer.observe(paragraph);
	return () => observer.disconnect();
};
</script>

<div class="prompt">
	{#if parts.length > 0}
		<div
			class={["body", { clamped: !expanded, overflows }]}
			{@attach measureBody}
		>
			<p>
				{#each parts as part, index (index)}
					{#if part.type === "text"}
						{part.text}
					{:else}
						{@const attachment = part.attachment}
						<AttachmentChip
							{attachment}
							onopen={attachment.type === "file" &&
							attachment.path.startsWith(`${view.root}/`)
								? () => view.openFile(attachment.path)
								: undefined}
						/>
					{/if}
				{/each}
			</p>
		</div>
		{#if overflows || expanded}
			<button
				type="button"
				class="more"
				data-nav
				aria-expanded={expanded}
				onclick={() => view.toggle(itemKey, false)}
			>
				{expanded ? "Show less" : "Show more"}
			</button>
		{/if}
	{/if}
</div>
{#if steered}
	<p class="steered">Sent into the running turn</p>
{/if}

<style>
/* The user's side of the conversation: a bubble at the right, as wide as its
   text up to most of the column, with a tighter corner toward its sender. */
.prompt {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	width: fit-content;
	max-width: 80%;
	margin-top: var(--spacing-2);
	margin-left: auto;
	padding: var(--spacing-2_5) var(--spacing-4);
	border-radius: var(--radius-bubble);
	border-bottom-right-radius: var(--radius-control);
	background: var(--color-selection);
	line-height: var(--leading-prose);
}

/* A chip sits in the line like a word. */
p :global(.chip) {
	padding-block: 0;
	vertical-align: top;
}

.body {
	position: relative;
}

.body.clamped {
	max-height: calc(var(--leading-prose) * 1em * 7);
	overflow: hidden;
}

.body.clamped.overflows::after {
	content: "";
	position: absolute;
	right: 0;
	bottom: 0;
	left: 0;
	height: calc(var(--leading-prose) * 2em);
	background: linear-gradient(to top, var(--color-selection), transparent);
	pointer-events: none;
}

.more {
	align-self: flex-start;
	color: var(--color-accent);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	outline-color: var(--color-focus);
}

.more:hover {
	text-decoration: underline;
}

.steered {
	margin-top: var(--spacing-0_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: right;
}

p {
	overflow-wrap: anywhere;
	white-space: pre-wrap;
}
</style>
