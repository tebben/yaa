<script lang="ts">
import ArrowDown from "@lucide/svelte/icons/arrow-down";
import { ContextMenu, IconButton } from "@yaa/ui";
import { followEnd } from "@yaa/ui/scroll";
import { VList, type VListHandle } from "virtua/svelte";
import { blocks } from "./activity.ts";
import { isWorking } from "./agent-status.ts";
import Entry from "./Entry.svelte";
import type { Transcript } from "./transcript.ts";
import type { TranscriptView } from "./transcript-view.svelte.ts";

// The virtualized transcript, which stays at its end while a turn streams
// unless it was scrolled up.
let { transcript, view }: { transcript: Transcript; view: TranscriptView } =
	$props();

let list = $state<VListHandle>();
const items = $derived(transcript.items);
const laidOut = $derived(blocks(items));
const follow = followEnd(
	() => list,
	() => laidOut,
);
$effect(() => view.scrolls(follow));
</script>

<ContextMenu
	label="Message actions"
	items={(event) => view.menu(laidOut, event.target)}
	class="transcript-menu"
>
	<div class="transcript" {@attach view.holds}>
		{#if transcript.items.length === 0}
			<p class="empty">Message the agent. Type / for commands.</p>
		{:else}
			<VList
				bind:this={list}
				data={laidOut}
				getKey={(item) => item.key}
				style="height: 100%; scrollbar-gutter: stable both-edges"
				onscroll={follow.scrolled}
				onresize={follow.resized}
			>
				{#snippet children(block, index)}
					<div
						class={["entry", { tail: index === laidOut.length - 1 }]}
						data-entry={block.key}
					>
						<Entry
							{block}
							{view}
							streaming={isWorking(transcript) && index === laidOut.length - 1}
						/>
					</div>
				{/snippet}
			</VList>
		{/if}
		{#if !follow.atEnd}
			<div class="scroll-end">
				<IconButton
					icon={ArrowDown}
					label={follow.unseen
						? "Scroll to bottom, new content"
						: "Scroll to bottom"}
					onclick={follow.scrollToEnd}
				/>
				{#if follow.unseen}
					<span class="dot" aria-hidden="true"></span>
				{/if}
			</div>
		{/if}
	</div>
</ContextMenu>

<style>
:global(.transcript-menu) {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
}

.transcript {
	position: relative;
	flex: 1;
	min-height: 0;
}

.transcript::after {
	content: "";
	position: absolute;
	right: 0;
	bottom: 0;
	left: 0;
	height: var(--spacing-3);
	background: linear-gradient(to top, var(--color-surface), transparent);
	pointer-events: none;
}

.scroll-end {
	position: absolute;
	bottom: var(--spacing-2);
	left: 50%;
	z-index: 1;
	transform: translateX(-50%);
}

.scroll-end :global(button) {
	width: var(--spacing-rail-button);
	height: var(--spacing-rail-button);
	border: 1px solid var(--color-border-strong);
	border-radius: 50%;
	background: var(--color-raised);
	color: var(--color-text);
}

.dot {
	position: absolute;
	top: 0;
	right: 0;
	width: var(--spacing-2);
	height: var(--spacing-2);
	border-radius: 50%;
	background: var(--color-accent);
	pointer-events: none;
}

.empty,
.entry {
	max-width: var(--spacing-reading);
	margin-inline: auto;
}

.empty {
	padding: var(--spacing-3) var(--spacing-4);
	color: var(--color-text-muted);
}

.entry {
	padding: var(--spacing-1_5) var(--spacing-4);
	user-select: text;
}

.entry.tail {
	padding-bottom: var(--spacing-4);
}
</style>
