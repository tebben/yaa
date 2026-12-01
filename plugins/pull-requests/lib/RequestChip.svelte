<script lang="ts">
import {
	checksShort,
	checksTone,
	orderChecks,
} from "@yaa/contracts/change-requests";
import type { FooterItemProps } from "@yaa/plugin-api/ui";
import { CheckIcon, RequestIcon, TooltipButton } from "@yaa/ui";
import { untrack } from "svelte";
import { createRequestSource } from "./request-source.svelte.ts";

// The worktree's request in the footer: its number and how its checks stand.
// Resting the pointer on it names the failed jobs; a click opens the panel.
let { item }: FooterItemProps = $props();
const context = untrack(() => item);
const source = createRequestSource(context);

const request = $derived(source.request);
const tone = $derived(request ? checksTone(request.checks) : "none");
const short = $derived(request ? checksShort(request.checks) : "");
const shown = $derived(
	request && request.state !== "merged" && request.state !== "closed",
);
const status = $derived(
	tone === "failed" ? "failed" : tone === "running" ? "running" : "passed",
);
const failed = $derived(
	request
		? orderChecks(request.checks).filter((job) => job.status === "failed")
		: [],
);
</script>

{#snippet detail()}
	{#if request}
		<p class="title">{request.title}</p>
		{#each failed as job (job.id)}
			<p class="job">
				<CheckIcon status="failed" class="size-3.5" />{job.name} failed
			</p>
		{/each}
		{#if failed.length === 0 && short !== ""}
			<p class="job">Checks {short}</p>
		{/if}
	{/if}
{/snippet}

{#if request}
	<span class="chip">
		<TooltipButton
			label="{source.terms.short} #{request.number}"
			shortcut={undefined}
			side="top"
			{detail}
			onclick={() => context.showPanel("pull-requests.request")}
		>
			<RequestIcon state={request.state} class="size-3" />
			<span class="number">#{request.number}</span>
			{#if shown && tone !== "none"}
				<CheckIcon {status} class="size-3" />
				<span>{short}</span>
			{:else if !shown}
				<span>{request.state}</span>
			{/if}
		</TooltipButton>
	</span>
{/if}

<style>
.chip {
	display: flex;
	flex-shrink: 0;
}
.chip :global(button) {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	outline-color: var(--color-focus);
}
.number {
	font-family: var(--font-mono);
}
.title {
	color: var(--color-text);
}
.job {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-soft);
}
</style>
