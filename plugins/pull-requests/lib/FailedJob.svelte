<script lang="ts">
import Bot from "@lucide/svelte/icons/bot";
import CirclePlus from "@lucide/svelte/icons/circle-plus";
import ExternalLink from "@lucide/svelte/icons/external-link";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import { formatDuration } from "@yaa/contracts/change-requests";
import type { CheckJob } from "@yaa/contracts/source-control";
import { Button, Icon } from "@yaa/ui";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";

// A failed job opened: how long it ran, the end of its log, the button that
// has the active chat's agent find the cause, and New issue, which quotes it.
let { pr, job }: { pr: PullRequestPanel; job: CheckJob } = $props();

$effect(() => pr.loadLog(job));
const log = $derived(pr.log(job));
const sentHere = $derived(pr.sent === job.id);
</script>

<div class="card">
	<p class="what">
		<strong>
			{job.durationSeconds === undefined
				? "Failed"
				: `Failed after ${formatDuration(job.durationSeconds)}`}
		</strong>
		{#if job.workflow}
			<span class="muted">{job.workflow}</span>
		{/if}
	</p>
	{#if typeof log === "string"}
		<pre class="tail">{pr.tail(log)}</pre>
	{:else if log instanceof Error}
		<p class="muted">The log could not be read: {log.message}</p>
	{:else if job.hasLog}
		<p class="muted">
			<Icon icon={LoaderCircle} spin class="size-3.5" /> Reading the log
		</p>
	{/if}
	<div class="buttons">
		<Button variant="primary" disabled={pr.busy} onclick={() => pr.fix(job)}>
			<Icon icon={Bot} class="size-3.5" />
			Fix with agent
		</Button>
		<Button disabled={pr.busy} onclick={() => pr.newIssue(job)}>
			<Icon icon={CirclePlus} class="size-3.5" />
			New issue
		</Button>
		{#if job.url}
			<Button onclick={() => window.open(job.url)}>
				<Icon icon={ExternalLink} class="size-3.5" />
				Open
			</Button>
		{/if}
	</div>
	<p class="note">
		{#if sentHere}
			Sent to the chat. Its changes wait for your review.
		{:else}
			Sends the job, the commit and the end of the log to the chat.
		{/if}
	</p>
</div>

<style>
.card {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	margin: var(--spacing-0_5) var(--spacing-2) var(--spacing-2);
	padding: var(--spacing-2_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-panel);
	background: var(--color-raised);
}
.what {
	display: flex;
	align-items: baseline;
	gap: var(--spacing-2);
}
strong {
	font-weight: var(--font-weight-medium);
}
.muted {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.tail {
	padding: var(--spacing-1_5) var(--spacing-2);
	overflow: hidden;
	border-radius: var(--radius-control);
	background: var(--color-chrome);
	color: var(--color-text-soft);
	font: var(--text-xs) / 17px var(--font-mono);
	white-space: pre;
	text-overflow: ellipsis;
}
.buttons {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	line-height: 17px;
}
</style>
