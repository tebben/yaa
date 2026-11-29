<script lang="ts">
import AttachmentChip from "./AttachmentChip.svelte";
import type { TranscriptItem } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// What the user sent.
let {
	text,
	attachments,
	view,
}: {
	text: string;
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

p {
	overflow-wrap: anywhere;
	white-space: pre-wrap;
}
</style>
