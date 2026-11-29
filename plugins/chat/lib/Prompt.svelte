<script lang="ts">
import AttachmentChip from "./AttachmentChip.svelte";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What the user sent.
let {
	text,
	attachments,
	steered,
	view,
}: {
	text: string;
	// Sent into a turn that was running.
	steered: boolean;
	attachments: Extract<TranscriptItem, { kind: "prompt" }>["attachments"];
	view: TranscriptView;
} = $props();
</script>

<div class="prompt">
	{#if attachments.length > 0}
		<div class="attachments">
			{#each attachments as attachment, index (index)}
				<AttachmentChip
					{attachment}
					onopen={attachment.type === "file" &&
					attachment.path.startsWith(`${view.root}/`)
						? () => view.openFile(attachment.path)
						: undefined}
				/>
			{/each}
		</div>
	{/if}
	{#if text !== ""}
		<p>{text}</p>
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
	margin-left: auto;
	padding: var(--spacing-2_5) var(--spacing-4);
	border-radius: var(--radius-bubble);
	border-bottom-right-radius: var(--radius-control);
	background: var(--color-selection);
	line-height: var(--leading-prose);
}

.attachments {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1);
}

.steered {
	margin-top: var(--spacing-0_5);
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
	text-align: right;
}

p {
	overflow-wrap: anywhere;
	white-space: pre-wrap;
}
</style>
