<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import { IconButton, PopoverButton } from "@yaa/ui";
import { isWorking } from "./agent-status.ts";
import ContextMeter from "./ContextMeter.svelte";
import ContextPopover from "./ContextPopover.svelte";
import type { ChatContext } from "./chat-context.svelte.ts";
import type {
	ChatPanelController,
	PickerCategory,
} from "./chat-panel.svelte.ts";
import type { Composer } from "./composer.svelte.ts";
import { contextSummary } from "./context-summary.ts";
import OptionMenus from "./OptionMenus.svelte";
import SendButton from "./SendButton.svelte";
import type { Transcript } from "./transcript.ts";

// Under the prompt: attaching, the options the agent runs with as menus that
// open from their buttons, the MCP servers and skills it loaded, which open
// the worktree's switches, how full its context is, and send, which is stop
// while a turn runs.
let {
	composer,
	transcript,
	pickers,
	agentContext,
	branch,
	keys,
	keysFor,
	onmenu,
	onselect,
	onstop,
}: {
	composer: Composer;
	transcript: Transcript;
	pickers: ChatPanelController["pickers"];
	agentContext: ChatContext;
	branch: string;
	// A command's first key, for the tooltips.
	keys: (command: string) => string | undefined;
	keysFor: (command: string) => readonly string[];
	onmenu: (category: PickerCategory, open: boolean) => void;
	onselect: (category: PickerCategory, value: string) => void;
	onstop: () => void;
} = $props();

const context = $derived(contextSummary(transcript));
</script>

<div class="bar">
	<IconButton icon={Plus} label="Attach files" onclick={composer.pickFiles} />
	{#if pickers.length > 0}
		<span class="divider" aria-hidden="true"></span>
		<OptionMenus
			{pickers}
			{keys}
			{onmenu}
			{onselect}
			restoreFocus={composer.focus}
		/>
	{/if}
	<div class="end">
		<PopoverButton
			label="MCP servers and skills"
			bind:open={agentContext.open}
			class="loaded"
		>
			{agentContext.label}
			{#snippet panel()}
				<ContextPopover context={agentContext} {branch} {keysFor} />
			{/snippet}
		</PopoverButton>
		{#if context}
			<ContextMeter summary={context} />
		{/if}
		<SendButton
			running={isWorking(transcript)}
			queueing={transcript.running}
			canSend={composer.hasDraft}
			hint={keys("chat.send")}
			onsend={composer.send}
			{onstop}
		/>
	</div>
</div>

<style>
/* Its width is what the menus collapse by. */
.bar {
	container-type: inline-size;
	display: flex;
	align-items: center;
	gap: var(--spacing-0_5);
}

/* The values on the menu buttons, a step below the other menus' buttons. */
.bar :global([aria-haspopup="menu"]) {
	font-size: var(--text-xs);
}

.divider {
	flex: none;
	width: 1px;
	height: var(--spacing-3_5);
	margin-inline: var(--spacing-1);
	background: color-mix(in srgb, var(--color-border-strong) 65%, transparent);
}

/* What the agent loaded, as quiet as the meter beside it. */
.end :global(.loaded) {
	display: flex;
	flex: none;
	align-items: center;
	height: var(--spacing-control);
	padding-inline: var(--spacing-1_5);
	border-radius: var(--radius-control);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}

.end :global(.loaded:hover),
.end :global(.loaded[data-state="open"]) {
	background: var(--color-hover);
	color: var(--color-text-soft);
}

.end :global(.loaded:focus-visible) {
	outline: 1px solid var(--color-focus);
}

.end {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	margin-left: auto;
}
</style>
