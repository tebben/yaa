<script lang="ts">
import Check from "@lucide/svelte/icons/check";
import Copy from "@lucide/svelte/icons/copy";
import ExternalLink from "@lucide/svelte/icons/external-link";
import GitMerge from "@lucide/svelte/icons/git-merge";
import Info from "@lucide/svelte/icons/info";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import ScanSearch from "@lucide/svelte/icons/scan-search";
import { Button, Icon, IconButton, Select } from "@yaa/ui";
import LeadButton from "./LeadButton.svelte";
import PushStatus from "./PushStatus.svelte";
import {
	MERGE_METHODS,
	type PullRequestPanel,
} from "./pull-request-panel.svelte.ts";

// One primary button, as the git panel has: the branch's next step. That is
// marking ready, merging, or archiving or deleting the worktree, unless work
// comes first: then committing or pushing leads, and the request's step
// stays beside it. Merging asks in place, where the button was.
let {
	pr,
	keys,
}: { pr: PullRequestPanel; keys: (command: string) => readonly string[] } =
	$props();
const primary = $derived(pr.primary);
const request = $derived(pr.source.request);
const merging = $derived(primary?.kind === "merge" && pr.confirming);
</script>

<div class="foot">
	{#if pr.problem}
		<p class="problem" role="alert">{pr.problem}</p>
	{/if}
	{#if merging && request}
		<b>Merge into {request.targetBranch}?</b>
		<Select
			label="Merge method"
			value={pr.method}
			options={MERGE_METHODS}
			onchange={(value) =>
				(pr.method =
					MERGE_METHODS.find((m) => m.value === value)?.value ?? pr.method)}
		/>
		<p class="reason">
			{#if pr.method === "squash"}
				The commits become one on {request.targetBranch}.
			{:else if pr.method === "rebase"}
				The commits are replayed on {request.targetBranch}.
			{:else}
				A merge commit joins the branch to {request.targetBranch}.
			{/if}
			The branch and the worktree stay until you delete them.
		</p>
		<div class="buttons">
			<Button onclick={pr.cancelConfirm}>Cancel</Button>
			<Button variant="primary" disabled={pr.busy} onclick={pr.submit}>
				{#if pr.busy}
					<Icon icon={LoaderCircle} spin class="size-3.5" />
				{:else}
					<Icon icon={GitMerge} class="size-3.5" />
				{/if}
				Confirm
			</Button>
		</div>
	{:else}
		<PushStatus {pr} />
		{#if pr.lacking}
			<p class="reason">
				<Icon icon={Info} class="size-3.5" />
				{pr.lacking}
			</p>
		{/if}
		<div class="buttons">
			{#if pr.lead}
				<LeadButton {pr} />
				{#if primary}
					<Button
						disabled={pr.busy || primary.blocked !== undefined}
						onclick={pr.submit}
						title={primary.blocked ?? primary.label}
					>
						<Icon
							icon={primary.kind === "finish" ? Check : GitMerge}
							class="size-3.5"
						/>
						{primary.kind === "ready"
							? "Ready"
							: primary.kind === "finish"
								? "Archive or delete"
								: "Merge"}
					</Button>
				{/if}
			{:else if primary}
				<span class="grow">
					<Button
						variant="primary"
						disabled={pr.busy || primary.blocked !== undefined}
						onclick={pr.submit}
						title={primary.blocked}
					>
						{#if pr.busy}
							<Icon icon={LoaderCircle} spin class="size-3.5" />
						{:else}
							<Icon
								icon={primary.kind === "finish" ? Check : GitMerge}
								class="size-3.5"
							/>
						{/if}
						{primary.label}
					</Button>
				</span>
			{:else}
				<span class="grow"></span>
			{/if}
			<IconButton
				icon={ScanSearch}
				label="Review this branch"
				shortcut={keys("pull-requests.request.review")}
				onclick={pr.reviewBranch}
			/>
			<IconButton
				icon={Copy}
				label="Copy link"
				shortcut={keys("pull-requests.request.copy")}
				onclick={pr.copy}
			/>
			<IconButton
				icon={ExternalLink}
				label="Open in the browser"
				shortcut={keys("pull-requests.request.open")}
				onclick={pr.open}
			/>
		</div>
		{#if primary?.blocked && !pr.lead}
			<p class="reason">
				<Icon icon={Info} class="size-3.5" />
				{primary.blocked}
			</p>
		{/if}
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
.buttons {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
.buttons :global(button) {
	width: auto;
}
.grow {
	display: flex;
	flex: 1;
	min-width: 0;
}
.grow :global(button) {
	flex: 1;
}
b {
	font-weight: var(--font-weight-medium);
}
.reason,
.problem {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	font-size: var(--text-xs);
}
.reason {
	color: var(--color-text-muted);
}
.problem {
	color: var(--color-state-error);
}
</style>
