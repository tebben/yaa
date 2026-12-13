<script lang="ts">
import type { BotInput, BotView } from "@yaa/contracts/bots";
import { ago, Switch } from "@yaa/ui";
import { channelGroups } from "../bots.ts";
import type { WorkflowsSection } from "./section.svelte.ts";

// The channels the bot listens on, by messages connector, each with what
// its listening found; a connector that cannot list them says why.
let {
	section,
	draft,
	saved,
}: { section: WorkflowsSection; draft: BotInput; saved: BotView | undefined } =
	$props();
const bots = $derived(section.bots);
const groups = $derived(channelGroups(bots.channels ?? [], draft.channels));

const chosen = (connector: string, channel: string) =>
	draft.channels.some(
		(one) => one.connector === connector && one.channel === channel,
	);
const toggle = (
	connector: string,
	channel: { id: string; name: string },
	on: boolean,
) =>
	bots.change({
		channels: on
			? [
					...draft.channels,
					{ connector, channel: channel.id, name: channel.name },
				]
			: draft.channels.filter(
					(one) => !(one.connector === connector && one.channel === channel.id),
				),
	});
const state = (connector: string, channel: string) =>
	saved?.listening.find(
		(one) => one.connector === connector && one.channel === channel,
	);
</script>

{#if bots.channels === undefined}
	<p class="note">Reading the channels…</p>
{:else if groups.length === 0}
	<p class="note">
		No messages connector is loaded. Microsoft 365 and IMAP mail come with yaa;
		sign in to one under Settings, Connectors.
	</p>
{/if}
{#each groups as group (group.connector)}
	<p class="connector">{group.title}</p>
	{#if group.problem !== null}
		<p class="note">
			Can't list its channels. Sign in to it or check it under Settings,
			Connectors.
		</p>
		<p class="muted detail">{group.problem}</p>
	{/if}
	{#each group.channels as channel (channel.id)}
		{@const on = chosen(group.connector, channel.id)}
		{@const listening = state(group.connector, channel.id)}
		<div class="channel">
			<Switch
				checked={on}
				label={`Listen on ${channel.name}`}
				onchange={(checked) => toggle(group.connector, channel, checked)}
			/>
			<span class="name">{channel.name}</span>
			{#if !channel.listed}
				<span class="muted">no longer listed</span>
			{:else if !channel.canReply}
				<span class="muted">can't reply here</span>
			{/if}
			{#if listening !== undefined}
				<span class="muted">
					{listening.heard} heard{listening.lastPoll === null
						? ""
						: ` · read ${ago(listening.lastPoll, section.now)}`}
				</span>
				{#if listening.error !== null}
					<span class="problem">{listening.error}</span>
				{/if}
			{/if}
		</div>
	{/each}
{/each}

<style>
.note,
.muted {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
.muted {
	font-size: var(--text-xs);
}
.detail {
	user-select: text;
}
.connector {
	margin: var(--spacing-2) 0 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.channel {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-1) 0;
}
.name {
	color: var(--color-text);
	font-size: var(--text-sm);
}
.problem {
	margin: 0;
	color: var(--color-state-error);
	font-size: var(--text-xs);
	user-select: text;
}
</style>
