<script lang="ts">
import CloudUpload from "@lucide/svelte/icons/cloud-upload";
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import Info from "@lucide/svelte/icons/info";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import { Button, Icon, Switch } from "@yaa/ui";
import LeadButton from "./LeadButton.svelte";
import PushStatus from "./PushStatus.svelte";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";
import ReviewFirst from "./ReviewFirst.svelte";

// The foot of the new request: the push, the review to run first, why it
// cannot be created yet or what creating it pushes, and the button.
let { pr }: { pr: PullRequestPanel } = $props();
const primary = $derived(pr.primary);
</script>

<div class="foot">
	<PushStatus {pr} />
	<ReviewFirst {pr} />
	{#if pr.lacking}
		<p class="reason">
			<Icon icon={Info} class="size-3.5" />
			{pr.lacking}
		</p>
	{:else if primary?.blocked}
		<p class="reason">
			<Icon icon={Info} class="size-3.5" />
			{primary.blocked}
		</p>
	{:else if pr.unpushed === null}
		<p class="reason">
			<Icon icon={CloudUpload} class="size-3.5" />
			{pr.branch} is published when you create the {pr.source.terms.singular}.
		</p>
	{:else if pr.unpushed}
		<p class="reason">
			<Icon icon={Info} class="size-3.5" />
			{pr.unpushed === 1
				? "1 commit is pushed"
				: `${pr.unpushed} commits are pushed`}
			when you create the {pr.source.terms.singular}.
		</p>
	{/if}
	{#if pr.lead}
		<div class="row">
			<LeadButton {pr} />
			{#if primary}
				<Button
					disabled={pr.busy || primary.blocked !== undefined}
					onclick={pr.submit}
					title={primary.blocked || primary.label}
				>
					<Icon icon={GitPullRequest} class="size-3.5" />
					Create anyway
				</Button>
			{/if}
		</div>
	{:else if primary}
		<div class="row">
			<label class="draft">
				<Switch
					checked={pr.draft}
					label="Draft"
					onchange={(checked) => (pr.draft = checked)}
				/>
				<span>Draft</span>
			</label>
			<span class="grow">
				<Button
					variant="primary"
					disabled={pr.busy || primary.blocked !== undefined}
					onclick={pr.submit}
					title={primary.blocked || primary.label}
				>
					{#if pr.busy}
						<Icon icon={LoaderCircle} spin class="size-3.5" />
					{:else}
						<Icon icon={GitPullRequest} class="size-3.5" />
					{/if}
					<span class="cut">{primary.label}</span>
				</Button>
			</span>
		</div>
	{/if}
</div>

<style>
.foot {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
.row {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
.grow {
	display: flex;
	flex: 1;
	min-width: 0;
}
.grow :global(button) {
	flex: 1;
	min-width: 0;
}
.cut {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.draft {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	font-size: var(--text-sm);
}
.reason {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
