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

const mcpCount = $derived(transcript.context?.mcpServers.length ?? 0);
const skillCount = $derived(transcript.context?.skills.length ?? 0);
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
		{#if mcpCount > 0 || skillCount > 0 || transcript.usage !== undefined}
			<div class="telemetry">
				{#if mcpCount > 0}
					<span class="counts" title={`${mcpCount} MCP servers loaded`}>
						<Icon icon={Plug} />{mcpCount}
					</span>
				{/if}
				{#if skillCount > 0}
					<span class="counts" title={`${skillCount} skills loaded`}>
						<Icon icon={Sparkles} />{skillCount}
					</span>
				{/if}
				{#if transcript.usage}
					<ContextMeter usage={transcript.usage} />
				{/if}
			</div>
			<span
				class={["divider", transcript.usage === undefined && "counts-only"]}
				aria-hidden="true"
			></span>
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
.bar {
	container-type: inline-size;
	display: flex;
	align-items: center;
	gap: var(--spacing-0_5);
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
	gap: var(--spacing-1_5);
	margin-left: auto;
}

.telemetry {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	padding-right: var(--spacing-0_5);
	font-variant-numeric: tabular-nums;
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
	.counts,
	.counts-only {
		display: none;
	}
}

.counts :global(svg) {
	width: var(--spacing-3);
	height: var(--spacing-3);
}
</style>
