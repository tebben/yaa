<script lang="ts">
import History from "@lucide/svelte/icons/history";
import MessageCircle from "@lucide/svelte/icons/message-circle";
import Plus from "@lucide/svelte/icons/plus";
import { keyParts } from "@yaa/commands/key-chord";
import type { IconSource, MenuItem } from "@yaa/ui";
import { Icon, IconButton, Menu } from "@yaa/ui";

// The panel header: the active agent's icon and chat title, with hover-only
// actions on the right for chat history (Menu) and starting a new chat.
let {
	title,
	agent,
	agentIcon,
	history,
	currentChat,
	historyOpen,
	historyKey,
	newKey,
	onhistoryopen,
	onselectchat,
	onnew,
	restoreFocus,
}: {
	title: string | undefined;
	agent: string | undefined;
	agentIcon: IconSource | undefined;
	history: readonly MenuItem[];
	currentChat: string;
	historyOpen: boolean;
	historyKey: string | undefined;
	newKey: string | undefined;
	onhistoryopen: (open: boolean) => void;
	onselectchat: (id: string) => void;
	onnew: () => void;
	restoreFocus: () => void;
} = $props();
</script>

<div class="title">
	<span class="badge" title={agent}>
		<Icon icon={agentIcon ?? MessageCircle} />
	</span>
	<span class="name">{title ?? "Chat"}</span>
	<div class="actions yaa-tab-actions">
		<Menu
			icon={History}
			label="Switch chat"
			title={historyKey ? `Switch chat (${historyKey})` : "Switch chat"}
			items={history}
			value={currentChat}
			empty="No chats in this worktree"
			open={historyOpen}
			side="bottom"
			align="end"
			onopenchange={onhistoryopen}
			onselect={onselectchat}
			{restoreFocus}
		/>
		<IconButton
			icon={Plus}
			label="New chat"
			shortcut={newKey ? keyParts(newKey) : undefined}
			tooltipSide="bottom"
			onclick={onnew}
		/>
	</div>
</div>

<style>
.title {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	height: 100%;
	min-width: 0;
	padding-left: var(--spacing-3);
}

.badge {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
}

.badge :global(svg),
.badge :global(span) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}

.name {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	font-weight: var(--font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}

.actions {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-0_5);
}
</style>
