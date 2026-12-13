<script lang="ts">
import { Bot, Plus } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import { navPrimary, navRow } from "@yaa/ui/focus";
import { botStatus } from "../bots.ts";
import type { WorkflowsSection } from "./section.svelte.ts";

// The Bots page: each bot with its project, workflow and how it listens.
let { section }: { section: WorkflowsSection } = $props();
const bots = $derived(section.bots);
</script>

<section class="bots" aria-label="Bots">
	<header class="head">
		<h1 class="title">Bots</h1>
		<IconButton icon={Plus} label="New bot" onclick={() => section.openBot()} />
	</header>
	<div class="body">
		<p class="text">
			A bot listens on chat channels or mailboxes and runs its workflow for each
			new message, answering from its own space and the spaces you grant it.
			While it reads more than its own space, each reply waits for you in the
			Inbox.
		</p>
		{#each bots.bots as bot (bot.id)}
			{@const status = botStatus(bot)}
			<button
				type="button"
				class="yaa-row row"
				onclick={() => section.openBot(bot.id)}
				{@attach navRow}
				{@attach navPrimary}
			>
				<Bot class="icon" size={16} />
				<span class="name">{bot.name}</span>
				<span class="muted">
					{section.projectName(bot.project)} · {bot.workflow.id}
				</span>
				<span class={["status", status.tone]}>{status.label}</span>
			</button>
		{:else}
			<p class="text muted">
				No bots yet. Add one with the plus above; connect a messages connector
				such as Microsoft 365 under Settings, Connectors first.
			</p>
		{/each}
	</div>
</section>

<style>
.bots {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.head {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2) 0 var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}
.title {
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-1);
	width: var(--spacing-settings-page);
	max-width: 100%;
	min-height: 0;
	margin: 0 auto;
	padding: var(--spacing-4);
	overflow-y: auto;
}
.text {
	margin: 0 0 var(--spacing-2);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	padding: var(--spacing-1_5) var(--spacing-2);
	text-align: left;
}
.row :global(.icon) {
	flex: none;
	color: var(--color-text-muted);
}
.name {
	flex: none;
	color: var(--color-text);
	font-size: var(--text-sm);
}
.muted {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	white-space: nowrap;
	text-overflow: ellipsis;
}
.status {
	flex: none;
	max-width: 50%;
	overflow: hidden;
	font-size: var(--text-xs);
	white-space: nowrap;
	text-overflow: ellipsis;
}
.on {
	color: var(--color-state-done);
}
.off {
	color: var(--color-text-muted);
}
.error {
	color: var(--color-state-error);
}
</style>
