<script lang="ts">
import type { PanelProps } from "@yaa/plugin-api/ui";
import ChatTitle from "./ChatTitle.svelte";
import Composer from "./Composer.svelte";
import { createChatPanel } from "./chat-panel.svelte.ts";
import Plan from "./Plan.svelte";
import ProviderList from "./ProviderList.svelte";
import Transcript from "./Transcript.svelte";

let { panel }: PanelProps = $props();
// A panel keeps its context for as long as it lives.
// svelte-ignore state_referenced_locally
const chat = createChatPanel(panel);
// svelte-ignore state_referenced_locally
const header = panel.header;
const keyOf = (command: string) => panel.commands.keysFor(command)[0];
</script>

<div class="header" {@attach header}>
	<ChatTitle
		title={chat.title}
		agent={chat.agent}
		agentIcon={chat.agentIcon}
		history={chat.history}
		currentChat={chat.shown?.id ?? ""}
		historyOpen={chat.historyOpen}
		historyKey={keyOf("chat.switch")}
		newKey={keyOf("chat.new")}
		onhistoryopen={chat.setHistoryOpen}
		onselectchat={chat.selectChat}
		onnew={chat.newChat}
		restoreFocus={chat.restoreFocus}
	/>
</div>

<div class="chat" {@attach chat.seen}>
	{#if chat.shown}
		{@const { id, transcript } = chat.shown}
		{#if transcript.plan.length > 0}
			<Plan entries={transcript.plan} />
		{/if}
		{#key id}
			<Transcript {transcript} view={chat.view} />
		{/key}
	{:else if chat.read}
		<div class="start">
			<ProviderList
				providers={chat.providers}
				picker={chat.picker}
				starting={chat.starting}
				refused={chat.refused}
				failure={chat.failure}
				hasChats={chat.hasChats}
				onsignin={chat.signIn}
				onback={chat.back}
				onsettings={chat.openAgentSettings}
			/>
		</div>
	{:else}
		<div class="start"></div>
	{/if}
	{#if chat.shown && chat.failure}
		<p class="failure" role="alert">{chat.failure}</p>
	{/if}
	{#if chat.shown}
		<Composer
			composer={chat.composer}
			transcript={chat.shown.transcript}
			edited={chat.edited}
			artifacts={chat.artifacts}
			limits={chat.limits}
			onreview={chat.review}
			onopen={(artifact) => chat.view.openArtifact(artifact)}
			onkeep={chat.view.keepArtifact}
			pickers={chat.pickers}
			agentContext={chat.agentContext}
			branch={panel.worktree.branch}
			keys={keyOf}
			keysFor={panel.commands.keysFor}
			onmenu={chat.menuChange}
			onselect={chat.selectOption}
			onstop={chat.stop}
		/>
	{/if}
</div>

<style>
.header {
	height: 100%;
	min-width: 0;
}

.chat {
	display: flex;
	flex-direction: column;
	height: 100%;
	font-size: var(--text-base);
	line-height: var(--leading-tight);
}

.start {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow-y: auto;
	padding: var(--spacing-4);
}

.failure {
	flex: none;
	padding: var(--spacing-1_5) var(--spacing-3);
	color: var(--color-state-error);
	user-select: text;
}
</style>
