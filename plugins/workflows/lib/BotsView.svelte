<script lang="ts">
import { Bot, Plus } from "@lucide/svelte";
import { IconButton, Page } from "@yaa/ui";
import { navPrimary, navRow } from "@yaa/ui/focus";
import { botStatus, botWorkflowName } from "../bots.ts";
import type { WorkflowsSection } from "./section.svelte.ts";

// The Bots page: each bot with its project, workflow and how it listens.
let { section }: { section: WorkflowsSection } = $props();
const bots = $derived(section.bots);
</script>

<Page title="Bots">
	{#snippet actions()}
		<IconButton icon={Plus} label="New bot" onclick={() => section.openBot()} />
	{/snippet}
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
					{section.projectName(bot.project)} ·
					{botWorkflowName(section.feed.workflows, bot)}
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
</Page>

<style>
.body {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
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
	color: var(--color-tone-green);
}
.off {
	color: var(--color-text-muted);
}
.error {
	color: var(--color-state-error);
}
</style>
