<script lang="ts">
import Ellipsis from "@lucide/svelte/icons/ellipsis";
import type { Annotation } from "@yaa/contracts/annotations";
import { Button, Menu, Switch, TextArea } from "@yaa/ui";
import { cardActions } from "./card-actions.ts";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// Under a finding: one note, and the buttons that send it. The note is the
// question for Ask, how to fix it for Fix, and the reason for Dismiss; the
// accent button is what Enter does.
let {
	panel,
	annotation,
}: { panel: ReviewPanelController; annotation: Annotation } = $props();
let menu = $state(false);
const actions = $derived(
	cardActions(annotation, panel.review, panel.statusOf(annotation)),
);
const fixing = $derived(panel.intent === "fix" && actions.fix === "button");
const run: Record<string, () => void> = {
	fix: () => panel.fix(),
	apply: () => panel.apply(annotation),
	resolve: () => panel.resolve(annotation),
	pick: () => panel.togglePick(annotation),
	edit: () => panel.edit(annotation),
	delete: () => panel.dismiss(annotation),
	copy: () => panel.copy(annotation),
	draft: () => panel.draftReplies([annotation.id]),
};
</script>

{#if actions.waiting}
	<div class="waiting">
		<p>{actions.waiting}</p>
		<div class="buttons">
			<Button disabled={panel.busy} onclick={() => panel.moveBack(annotation)}>
				Move back to open
			</Button>
			{#if actions.verify}
				<Button
					disabled={panel.busy}
					onclick={() => panel.verify([annotation.id])}
				>
					Verify again
				</Button>
			{/if}
		</div>
	</div>
{/if}
<TextArea
	aria-label={actions.reviewer ? "Reply on the host" : "Note for the agent"}
	placeholder={actions.reviewer
		? "Reply on the host"
		: fixing
			? "How to fix it (optional). Enter sends it to fix"
			: actions.dismiss === "Dismiss"
				? "Ask the agent, or say why you dismiss it"
				: "Ask the agent about it"}
	bind:value={panel.reply}
	onkeydown={(event) => {
		if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault();
			panel.send();
		}
	}}
	{@attach panel.attachReply}
/>
<div class="buttons">
	{#if actions.include}
		<label class="include">
			<Switch
				checked={annotation.pick === "yes"}
				label="Include in the review you publish"
				onchange={() => panel.togglePick(annotation)}
			/>
			<span>Include in review</span>
		</label>
	{/if}
	{#if actions.dismiss}
		<Button disabled={panel.busy} onclick={() => panel.dismiss(annotation)}>
			{actions.dismiss}
		</Button>
	{/if}
	{#if actions.reopen}
		<Button disabled={panel.busy} onclick={() => panel.resolve(annotation)}>
			Reopen
		</Button>
	{/if}
	{#if actions.apply === "button"}
		<Button
			disabled={panel.busy}
			title="Writes the suggested change to the file and resolves it"
			onclick={() => panel.apply(annotation)}
		>
			Apply
		</Button>
	{/if}
	<Button
		variant={fixing ? "default" : "primary"}
		disabled={panel.busy || panel.reply.trim() === ""}
		title={actions.reviewer ? undefined : "Asks in the review's chat"}
		onclick={panel.ask}
	>
		{actions.reviewer ? "Reply" : "Ask"}
	</Button>
	{#if actions.fix === "button"}
		<Button
			variant={fixing ? "primary" : "default"}
			disabled={panel.busy}
			title="Sends it to the review's agent to fix, with the note as how"
			onclick={panel.fix}
		>
			Fix
		</Button>
	{/if}
	<Menu
		icon={Ellipsis}
		label="More"
		items={actions.more}
		value=""
		open={menu}
		onopenchange={(next) => (menu = next)}
		onselect={(value) => {
			menu = false;
			run[value]?.();
		}}
		side="bottom"
		align="end"
	/>
</div>

<style>
.waiting {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}

.buttons {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: flex-end;
	gap: var(--spacing-1_5);
}

.include {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	white-space: nowrap;
}
</style>
