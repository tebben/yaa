<script lang="ts">
import Brain from "@lucide/svelte/icons/brain";
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import { Icon } from "@yaa/ui";
import {
	duration,
	formatDuration,
	type ThinkingItem,
	thoughtHeadline,
} from "./activity.ts";
import Markdown from "./Markdown.svelte";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// The agent's thinking: what it is about, how long it took, and the whole
// text on request.
let {
	item,
	view,
	streaming,
}: {
	item: ThinkingItem;
	view: TranscriptView;
	streaming: boolean;
} = $props();

const open = $derived(view.isOpen(item.key, view.expandThinking));
const took = $derived(formatDuration(duration([item])));
</script>

<div class="row">
	<Icon icon={Brain} />
	<button
		type="button"
		data-nav
		aria-expanded={open}
		onclick={() => view.toggle(item.key, view.expandThinking)}
	>
		<span class="label">
			{streaming ? "Thinking" : "Thought"}{took && !streaming
				? ` for ${took}`
				: ""}
		</span>
		{#if !open}
			<span class="headline">{thoughtHeadline(item.text)}</span>
		{/if}
		<Icon icon={open ? ChevronDown : ChevronRight} />
	</button>
</div>
{#if open}
	<div class="text">
		<Markdown text={item.text} {view} {streaming} />
	</div>
{/if}

<style>
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-row);
	color: var(--color-text-soft);
	font-size: var(--text-2xs);
}

.row > :global(svg) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
	color: var(--color-tone-purple);
}

button {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	outline-color: var(--color-focus);
}

button :global(svg) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
	color: var(--color-text-muted);
}

.label {
	flex: none;
}

button:hover .label {
	color: var(--color-text);
}

.headline {
	overflow: hidden;
	color: var(--color-text-muted);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.text {
	padding-left: calc(var(--spacing-3_5) + var(--spacing-2));
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
}
</style>
