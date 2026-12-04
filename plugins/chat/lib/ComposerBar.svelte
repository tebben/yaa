<script lang="ts">
import Plus from "@lucide/svelte/icons/plus";
import { IconButton } from "@yaa/ui";
import { isWorking } from "./agent-status.ts";
import ContextMeter from "./ContextMeter.svelte";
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
// open from their buttons, how full its context is, and send, which is stop
// while a turn runs.
let {
	composer,
	transcript,
	pickers,
	keys,
	onmenu,
	onselect,
	onstop,
}: {
	composer: Composer;
	transcript: Transcript;
	pickers: ChatPanelController["pickers"];
	// A command's first key, for the tooltips.
	keys: (command: string) => string | undefined;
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
	font-size: var(--text-3xs);
}

.divider {
	flex: none;
	width: 1px;
	height: var(--spacing-3_5);
	margin-inline: var(--spacing-1);
	background: color-mix(in srgb, var(--color-border-strong) 65%, transparent);
}

.end {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	margin-left: auto;
}
</style>
