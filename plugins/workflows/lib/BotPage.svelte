<script lang="ts">
import { RefreshCw, Trash2 } from "@lucide/svelte";
import type { SectionContext } from "@yaa/plugin-api/ui";
import { Button, IconButton, Page, registerCommands, Switch } from "@yaa/ui";
import { untrack } from "svelte";
import { readsLine } from "../bots.ts";
import BotChannels from "./BotChannels.svelte";
import BotFields from "./BotFields.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";

// A bot's page: whether it listens and what it reads, how it answers and
// where it listens. Changes wait for Save (Ctrl S) and stay while the user
// looks elsewhere.
let {
	section,
	context,
	id,
}: {
	section: WorkflowsSection;
	context: SectionContext;
	id: string | undefined;
} = $props();
const bots = $derived(section.bots);
const saved = $derived(bots.bot(id));
const draft = $derived(bots.draft);
registerCommands(untrack(() => context).commands, {
	"workflows.bot.save": () => void section.saveBot(),
});

const listening = $derived(
	saved === undefined
		? "Not added yet. It listens once you add it with Listening on."
		: saved.enabled
			? "Listening: it reads its channels every minute and runs its workflow for each new message."
			: "Not listening.",
);
</script>

<Page title={saved?.name ?? "New bot"}>
	{#snippet actions()}
		{#if bots.changed && saved !== undefined}
			<span class="unsaved">Unsaved</span>
			<Button onclick={() => section.revertBot()}>Discard</Button>
		{/if}
		{#if saved !== undefined}
			<IconButton
				icon={Trash2}
				label="Remove the bot; its space and what is in it stay"
				onclick={() => void section.removeBot(saved.id)}
			/>
		{/if}
		<Button
			variant="primary"
			disabled={bots.busy || !bots.changed}
			title={bots.problem ?? "Ctrl S"}
			onclick={() => void section.saveBot()}
		>
			{saved === undefined ? "Add bot" : "Save"}
		</Button>
	{/snippet}
	{#if draft !== undefined}
		<div class="body">
			{#if bots.tried && bots.problem !== null}
				<p class="problem">{bots.problem}</p>
			{/if}
			<div class="listen">
				<Switch
					checked={draft.enabled}
					label="Listening"
					onchange={(enabled) => bots.change({ enabled })}
				/>
				<span class="text">
					{listening}
					{#if saved !== undefined && draft.enabled !== saved.enabled}
						{draft.enabled ? "It starts" : "It stops"} when you save.
					{/if}
				</span>
			</div>
			<p class="text">
				{saved === undefined
					? "It reads its own space, made when you add it, and replies without asking. Granting it another space makes each reply wait for you in the Inbox."
					: readsLine(saved)}
				Grant spaces under Access on a space's page in the Knowledge section;
				local-only spaces such as Personal are never granted to a bot.
			</p>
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
		</div>
	{/if}
</Page>

<style>
.body {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
}
.heading-row,
.listen {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
.heading-row {
	justify-content: space-between;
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
.unsaved {
	color: var(--color-state-attention);
	font-size: var(--text-xs);
	white-space: nowrap;
}
.problem {
	margin: 0;
	color: var(--color-state-attention);
	font-size: var(--text-sm);
}
</style>
