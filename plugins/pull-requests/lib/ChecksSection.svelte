<script lang="ts">
import ChevronDown from "@lucide/svelte/icons/chevron-down";
import ChevronRight from "@lucide/svelte/icons/chevron-right";
import ExternalLink from "@lucide/svelte/icons/external-link";
import {
	checksTone,
	formatDuration,
	groupChecks,
	tallyChecks,
} from "@yaa/contracts/change-requests";
import type { CheckJob, CheckStatus } from "@yaa/contracts/source-control";
import { CheckIcon, Icon } from "@yaa/ui";
import FailedJob from "./FailedJob.svelte";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";

// The jobs of a request, failed ones first and open, under a bar with one
// segment for each.
let { pr, checks }: { pr: PullRequestPanel; checks: readonly CheckJob[] } =
	$props();

const groups = $derived(groupChecks(checks));
const tally = $derived(tallyChecks(checks));
const segments = $derived(groups.flatMap(({ jobs }) => jobs));
const finished = $derived(
	tally.passed + tally.skipped + tally.failed + tally.cancelled,
);
// The count takes the colour of the run as a whole, so a finished run with
// skipped jobs reads as passed.
const tone = $derived(checksTone(checks));
// Jobs that did not run, or not yet, say so where a duration would be.
const worded: ReadonlySet<CheckStatus> = new Set([
	"queued",
	"skipped",
	"cancelled",
]);
</script>

{#if checks.length > 0}
	<section class="checks" aria-label="Checks">
		<h3>
			<span>Checks</span>
			<span class={["count", tone]}>{finished}/{tally.total}</span>
		</h3>
		<div class="bar" aria-hidden="true">
			{#each segments as job (job.id)}
				<span class={job.status}></span>
			{/each}
		</div>
		{#each groups as group (group.workflow)}
			{#if group.workflow !== "" && groups.length > 1}
				<p class="group">{group.workflow}</p>
			{/if}
			{#each group.jobs as job (job.id)}
				{@const open = job.status === "failed" && pr.isOpen(job)}
				<div class="job yaa-row yaa-row-focus-within">
					<button
						type="button"
						class="row"
						data-job={job.id}
						aria-expanded={job.status === "failed" ? open : undefined}
						onclick={() =>
							job.status === "failed" ? pr.toggle(job) : undefined}
					>
						<CheckIcon status={job.status} class="size-4" />
						<span class="name">{job.name}</span>
						{#if worded.has(job.status)}
							<span class="duration">{job.status}</span>
						{:else if job.durationSeconds !== undefined}
							<span class="duration"
								>{formatDuration(job.durationSeconds)}</span
							>
						{/if}
						{#if job.status === "failed"}
							<Icon
								icon={open ? ChevronDown : ChevronRight}
								class="size-3.5 muted"
							/>
						{/if}
					</button>
					{#if job.url}
						<a
							class="link"
							href={job.url}
							target="_blank"
							rel="noreferrer"
							aria-label="Open {job.name} on the host"
						>
							<Icon icon={ExternalLink} class="size-3.5" />
						</a>
					{/if}
				</div>
				{#if open}
					<FailedJob {pr} {job} />
				{/if}
			{/each}
		{/each}
	</section>
{/if}

<style>
.checks {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	padding-top: var(--spacing-1);
	overflow: hidden auto;
}
h3 {
	display: flex;
	align-items: center;
	justify-content: space-between;
	height: calc(var(--spacing-control) + var(--spacing-1));
	padding: 0 var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-transform: uppercase;
}
.count {
	color: var(--color-text-muted);
	text-transform: none;
}
.count.passed {
	color: var(--color-tone-green);
}
.count.failed {
	color: var(--color-tone-red);
}
.count.running {
	color: var(--color-tone-blue);
}
.bar {
	display: flex;
	flex: none;
	gap: var(--spacing-0_5);
	height: var(--spacing-1);
	margin: 0 var(--spacing-3) var(--spacing-1_5);
}
.bar span {
	flex: 1;
	border-radius: var(--spacing-0_5);
	background: var(--color-border-strong);
}
.bar .passed {
	background: var(--color-tone-green);
}
.bar .failed {
	background: var(--color-tone-red);
}
.bar .running {
	background: var(--color-tone-blue);
}
/* Waiting is hollow; skipped and cancelled are filled but quiet. */
.bar .queued {
	background: none;
	box-shadow: inset 0 0 0 1px var(--color-border-strong);
}
.bar .skipped,
.bar .cancelled {
	background: var(--color-text-muted);
}
.group {
	padding: var(--spacing-1) var(--spacing-3);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.job {
	display: flex;
	flex: none;
	align-items: center;
	padding-right: var(--spacing-2);
}
/* The job the keys are on, told apart from the one pointed at. */
.job:has(.row:focus-visible)::after {
	background: var(--row-selection);
}
.row {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--spacing-2);
	min-width: 0;
	height: calc(var(--spacing-control) + var(--spacing-0_5));
	padding: 0 0 0 var(--spacing-3);
	color: var(--color-text);
	font-size: var(--text-sm);
	text-align: left;
	outline: none;
}
.name {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.duration {
	color: var(--color-text-muted);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.row :global(.muted) {
	color: var(--color-text-muted);
}
.link {
	display: flex;
	align-items: center;
	justify-content: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	border-radius: var(--radius-control);
	color: var(--color-text-muted);
	outline-color: var(--color-focus);
}
.link:hover,
.link:focus-visible {
	color: var(--color-text);
}
.link:focus-visible {
	outline: 1px solid var(--color-focus);
	outline-offset: -1px;
}
</style>
