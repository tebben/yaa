<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import MessageCircle from "@lucide/svelte/icons/message-circle";
import Plus from "@lucide/svelte/icons/plus";
import { Icon, IconButton } from "@yaa/ui";

// The panel header: the chat on screen, which opens the list of chats, and
// the new chat button.
let {
	title,
	agent,
	onswitch,
	onnew,
}: {
	title: string | undefined;
	// Who the chat is with.
	agent: string | undefined;
	onswitch: () => void;
	onnew: () => void;
} = $props();
</script>

<div class="title">
	<Icon icon={MessageCircle} />
	<button
		type="button"
		class="switch"
		aria-label="Switch chat"
		onclick={onswitch}
	>
		<span class="name">{title ?? "Chat"}</span>
		<Icon icon={ChevronDown} />
	</button>
	{#if agent}
		<span class="agent">{agent}</span>
	{/if}
	<IconButton icon={Plus} label="New chat" onclick={onnew} />
</div>

<style>
.title {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	height: 100%;
	min-width: 0;
	padding-left: var(--spacing-3);
}

.title > :global(svg),
.switch :global(svg) {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.switch {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	min-width: 0;
	padding: var(--spacing-0_5) var(--spacing-1);
	border-radius: var(--radius-control);
	font-weight: var(--font-weight-medium);
	outline: none;
}

.switch:hover,
.switch:focus-visible {
	background: var(--color-hover);
}

.agent {
	flex: none;
	margin-right: auto;
	margin-left: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}

.name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
