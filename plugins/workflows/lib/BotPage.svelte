<script lang="ts">
import { RefreshCw, Trash2 } from "@lucide/svelte";
import { Button, IconButton, Switch } from "@yaa/ui";
import { readsLine } from "../bots.ts";
import BotChannels from "./BotChannels.svelte";
import BotFields from "./BotFields.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";

// A bot's page: who it is and how it answers, where it listens, what it
// reads, and whether it listens now; Save keeps the changes.
let { section, id }: { section: WorkflowsSection; id: string | undefined } =
	$props();
const bots = $derived(section.bots);
const saved = $derived(bots.bot(id));
const draft = $derived(bots.draft);
</script>

<section class="bot" aria-label="Bot">
	<header class="head">
		<h1 class="title">{saved?.name ?? "New bot"}</h1>
		<div class="actions">
			{#if saved !== undefined}
				<IconButton
					icon={Trash2}
					label="Remove the bot"
					onclick={() => void section.removeBot(saved.id)}
				/>
			{/if}
			<Button
				variant="primary"
				disabled={bots.busy || bots.problem !== null}
				title={bots.problem ?? undefined}
				onclick={() => void section.saveBot()}
			>
				{saved === undefined ? "Add bot" : "Save"}
			</Button>
		</div>
	</header>
	{#if draft !== undefined}
		<div class="body">
			<div class="listen">
				<Switch
					checked={draft.enabled}
					label="Listening"
					onchange={(enabled) => bots.change({ enabled })}
				/>
				<span class="text">
					{draft.enabled
						? "Listening: it reads its channels every minute and runs its workflow for each new message."
						: "Not listening. Turn it on, then save."}
				</span>
			</div>
			{#if bots.problem !== null}
				<p class="problem">{bots.problem}</p>
			{/if}
			<h2 class="heading">How it answers</h2>
			<BotFields {section} {draft} />
			<div class="heading-row">
				<h2 class="heading">Channels</h2>
				<IconButton
					icon={RefreshCw}
					label="Read the channels again"
					onclick={bots.refreshChannels}
				/>
			</div>
			<BotChannels {section} {draft} {saved} />
			<h2 class="heading">What it reads</h2>
			<p class="text">
				{saved === undefined
					? "Its own space, made when you add it. Grant it more on a space's page in the Knowledge section."
					: `${readsLine(saved)} Grant spaces on a space's page in the Knowledge section; local-only spaces such as Personal are never granted to a bot.`}
			</p>
		</div>
	{/if}
</section>

<style>
.bot {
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
.actions,
.heading-row,
.listen {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
.heading-row {
	justify-content: space-between;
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
	gap: var(--spacing-3);
	width: var(--spacing-settings-page);
	max-width: 100%;
	min-height: 0;
	margin: 0 auto;
	padding: var(--spacing-4);
	overflow-y: auto;
}
.heading {
	margin: var(--spacing-2) 0 0;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.text {
	margin: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.problem {
	margin: 0;
	color: var(--color-state-attention);
	font-size: var(--text-sm);
}
</style>
