<script lang="ts">
import Plug from "@lucide/svelte/icons/plug";
import Plus from "@lucide/svelte/icons/plus";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { Icon, IconButton } from "@yaa/ui";
import { isWorking } from "./agent-status.ts";
import ContextMeter from "./ContextMeter.svelte";
import type {
	ChatPanelController,
	PickerCategory,
} from "./chat-panel.svelte.ts";
import type { Composer } from "./composer.svelte.ts";
import OptionMenus from "./OptionMenus.svelte";
import SendButton from "./SendButton.svelte";
import type { Transcript } from "./transcript.ts";

// Under the prompt: attaching, the options the agent runs with as menus that
// open from their buttons, what its context holds and how full it is, and
// send, which is stop while a turn runs.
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
</script>

<div class="bar">
	<IconButton icon={Plus} label="Attach files" onclick={composer.pickFiles} />
	<OptionMenus
		{pickers}
		{keys}
		{onmenu}
		{onselect}
		restoreFocus={composer.focus}
	/>
	<div class="end">
		{#if transcript.context}
			{@const { mcpServers, skills } = transcript.context}
			<span class="counts" title={`${mcpServers.length} MCP servers loaded`}>
				<Icon icon={Plug} />{mcpServers.length}
			</span>
			<span class="counts" title={`${skills.length} skills loaded`}>
				<Icon icon={Sparkles} />{skills.length}
			</span>
		{/if}
		{#if transcript.usage}
			<ContextMeter usage={transcript.usage} />
		{/if}
		<SendButton
			running={isWorking(transcript)}
			hint={keys("chat.send")}
			onsend={composer.send}
			{onstop}
		/>
	</div>
</div>

<style>
.bar {
	container-type: inline-size;
	display: flex;
	align-items: center;
	gap: var(--spacing-0_5);
}

.end {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-3);
	margin-left: auto;
}

.counts {
	display: flex;
	align-items: center;
	gap: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}

/* What the context holds gives way when the panel is narrow. */
@container (max-width: 28rem) {
	.counts {
		display: none;
	}
}

.counts :global(svg) {
	width: var(--spacing-3);
	height: var(--spacing-3);
}
</style>
