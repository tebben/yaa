<script lang="ts">
import Ellipsis from "@lucide/svelte/icons/ellipsis";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import X from "@lucide/svelte/icons/x";
import { Button, Icon, IconButton, Menu } from "@yaa/ui";
import FixAll from "./FixAll.svelte";
import type { ReviewPanelController } from "./review-panel.svelte.ts";

// What the review needs next: a line that says it, the one button that
// does it where there is one, and the rest in a menu. Nothing here sends
// every finding to the agent at a click.
let { panel }: { panel: ReviewPanelController } = $props();
const review = $derived(panel.review);
const next = $derived(panel.next);
// So many queued messages show; the rest are counted.
const SHOWN = 3;
const actions = $derived(review?.actions ?? []);
const run: Record<string, () => void> = {
	fixAll: () => panel.sendAll(),
	publish: () => panel.openPublishing(),
	drafts: () => panel.draftAllReviewerThreads(),
	rereview: () => panel.rereview(),
	second: () => panel.openSecondOpinion(),
	copy: () => panel.copyReport(),
	rebase: () => panel.rebase(),
	start: () => panel.openStart(),
};
</script>

{#if panel.fixingAll}
	<FixAll {panel} />
{:else}
	<div class="foot">
		{#each actions.slice(0, SHOWN) as action (action.id)}
			<p class="queued">
				<span>Queued: {action.label}</span>
				<IconButton
					icon={X}
					size="row"
					label={`Cancel ${action.label}`}
					onclick={() => panel.cancelQueued(action.id)}
				/>
			</p>
		{/each}
		{#if actions.length > SHOWN}
			<p class="queued">and {actions.length - SHOWN} more queued</p>
		{/if}
		<div class="line">
			<p class="status" role="status">
				{#if next?.working}
					<Icon icon={LoaderCircle} class="size-3.5 shrink-0 animate-spin" />
				{/if}
				<span>
					{next?.text ??
						`${panel.openFindings} open ${panel.openFindings === 1 ? "annotation" : "annotations"}`}
				</span>
			</p>
			{#if review === null}
				<Button
					variant="primary"
					disabled={panel.busy}
					onclick={panel.openStart}
				>
					Start review
				</Button>
			{:else if next && !next.working && next.unconfirmed.length > 0}
				<Button
					disabled={panel.busy}
					onclick={() => panel.verify(next.unconfirmed)}
				>
					Verify again
				</Button>
			{:else if !review.own}
				<Button
					variant="primary"
					disabled={panel.busy}
					onclick={panel.openPublishing}
				>
					Publish review
				</Button>
			{:else if next &&
				!next.working &&
				panel.openFindings === 0 &&
				review.summary}
				<Button disabled={panel.busy} onclick={panel.rereview}>
					Review again
				</Button>
			{/if}
			{#if review !== null}
				<Menu
					icon={Ellipsis}
					label="More review actions"
					items={panel.footItems}
					value=""
					open={panel.moreOpen}
					onopenchange={(open) => (panel.moreOpen = open)}
					onselect={(value) => {
						panel.moreOpen = false;
						run[value]?.();
					}}
					align="end"
				/>
			{/if}
		</div>
	</div>
{/if}

<style>
.foot {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-2) var(--spacing-3) var(--spacing-3);
	border-top: 1px solid var(--color-border);
}

.line {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-height: var(--spacing-control);
}

.status {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}

.queued {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	min-height: var(--spacing-row);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
