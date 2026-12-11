<script lang="ts">
import CornerDownRight from "@lucide/svelte/icons/corner-down-right";
import Pencil from "@lucide/svelte/icons/pencil";
import X from "@lucide/svelte/icons/x";
import type { QueuedPrompt } from "@yaa/contracts/agent-events";
import { Icon, IconButton } from "@yaa/ui";
import { plainPrompt } from "./plain-prompt.ts";

// The messages written while a turn runs, which go out when it ends, above
// the prompt. Each can go into the running turn now, where the agent takes
// that, come back into the prompt to change, or be dropped.
let {
	queued,
	steering,
	onsteer,
	onrecall,
	onremove,
}: {
	queued: readonly QueuedPrompt[];
	// Whether the agent takes a message into the running turn.
	steering: boolean;
	onsteer: (index: number) => void;
	onrecall: (index: number) => void;
	onremove: (index: number) => void;
} = $props();

const firstLine = (message: QueuedPrompt) =>
	message.label ??
	plainPrompt(message.text, message.attachments)
		.split("\n")
		.find((line) => line.trim() !== "") ??
	`${message.attachments.length} attached`;
</script>

{#each queued as message, index (message.id)}
	<div class="queued">
		<span class="meta">Queued</span>
		<span class="text">{firstLine(message)}</span>
		{#if steering}
			<button type="button" class="steer" onclick={() => onsteer(index)}>
				<Icon icon={CornerDownRight} />
				Steer now
			</button>
		{/if}
		<IconButton
			icon={Pencil}
			label="Change the message"
			size="row"
			onclick={() => onrecall(index)}
		/>
		<IconButton
			icon={X}
			label="Remove the message"
			size="row"
			onclick={() => onremove(index)}
		/>
	</div>
{/each}

<style>
.queued {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	margin-inline: var(--spacing-3);
	padding: var(--spacing-0_5) var(--spacing-1) var(--spacing-0_5)
		var(--spacing-3);
	border: 1px solid
		color-mix(in srgb, var(--color-border-strong) 55%, var(--color-border));
	border-bottom: 0;
	border-radius: var(--radius-overlay) var(--radius-overlay) 0 0;
	background: var(--color-menu);
	font-size: var(--text-sm);
}

.queued + .queued {
	border-radius: 0;
}

.meta {
	flex: none;
	color: var(--color-text-muted);
}

.text {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-soft);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.steer {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	padding: 0 var(--spacing-2);
	border: 1px solid
		color-mix(in srgb, var(--color-border-strong) 55%, var(--color-border));
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	outline-color: var(--color-focus);
}

.steer:hover {
	background: var(--color-hover);
	color: var(--color-text);
}

.steer :global(svg) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}
</style>
