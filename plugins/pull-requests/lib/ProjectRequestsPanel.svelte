<script lang="ts">
import GitBranch from "@lucide/svelte/icons/git-branch";
import Plus from "@lucide/svelte/icons/plus";
import ScanSearch from "@lucide/svelte/icons/scan-search";
import Search from "@lucide/svelte/icons/search";
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import { CheckIcon, Icon, RequestIcon, Segmented, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import AbsenceCard from "./AbsenceCard.svelte";
import { createProjectRequests } from "./project-requests.svelte.ts";

// The project's change requests with their review and checks. A row opens the
// worktree of its branch, or checks the branch out into a new one.
let { panel }: ProjectPanelProps = $props();
const requests = createProjectRequests(untrack(() => panel));
const options = $derived([
	{ value: "open", label: `Open ${requests.count("open")}` },
	{ value: "draft", label: `Draft ${requests.count("draft")}` },
	{ value: "closed", label: `Closed ${requests.count("closed")}` },
]);
const checkStatus = {
	failed: "failed",
	running: "running",
	passed: "passed",
} as const;
</script>

<section class="requests" aria-label={requests.terms.plural}>
	{#if requests.absence?.kind === "loading"}
		<p class="note">Reading the requests…</p>
	{:else if requests.absence}
		<AbsenceCard
			absence={requests.absence}
			terms={requests.terms}
			onsignin={requests.signIn}
		/>
	{:else}
		<div class="bar">
			<Segmented
				value={requests.filter}
				{options}
				label="Which requests"
				onchange={requests.setFilter}
			/>
			<span class="filter">
				<TextField
					icon={Search}
					placeholder="Filter"
					aria-label="Filter the requests"
					bind:value={
						() => requests.query,
						(text) => (requests.query = text ?? "")
					}
				/>
			</span>
		</div>
		<ul>
			{#each requests.rows as row (row.request.number)}
				<li
					class="item yaa-row yaa-row-focus-within"
					data-request-number={row.request.number}
					{@attach requests.rowMenu}
				>
					<button
						type="button"
						class="row"
						data-row
						data-nav-primary
						onclick={() => requests.act(row)}
					>
						<RequestIcon state={row.request.state} class="size-4" />
						<span class="what">
							<span class="title">{row.request.title}</span>
							<span class="meta">
								<span class="mono">#{row.request.number}</span>
								· {row.request.author} ·
								<span class="mono">{row.request.sourceBranch}</span>
							</span>
						</span>
						<span class="review" title={row.review.text}>
							<span class={["dot", row.review.tone]}></span>
							<span class="words">{row.review.text}</span>
						</span>
						<span class="checks">
							{#if row.checks === "none"}
								<span class="muted words">No checks</span>
							{:else}
								<CheckIcon status={checkStatus[row.checks]} class="size-4" />
								<span class="words">{row.short}</span>
							{/if}
						</span>
						<span class="action">
							<Icon icon={row.worktree ? GitBranch : Plus} class="size-3.5" />
							<span class="words"
								>{row.worktree ? row.worktree.branch : "New worktree"}</span
							>
						</span>
					</button>
					<button
						type="button"
						class="review-button"
						title="Review (V)"
						aria-label="Review #{row.request.number}"
						onclick={() => requests.review(row)}
					>
						<Icon icon={ScanSearch} class="size-3.5" />
					</button>
				</li>
			{:else}
				<li class="note">No {requests.terms.plural} here.</li>
			{/each}
		</ul>
		{#if requests.problem}
			<p class="problem" role="alert">{requests.problem}</p>
		{/if}
	{/if}
</section>

<style>
.requests {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	container: requests / inline-size;
}
.bar {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-panel-header);
	padding: var(--spacing-1) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.filter {
	flex: 1;
	min-width: 0;
	margin-left: auto;
	max-width: 14rem;
}
ul {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
}
.item {
	display: flex;
	align-items: center;
	border-bottom: 1px solid var(--color-border);
}
.review-button {
	display: grid;
	flex: none;
	place-items: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	margin-right: var(--spacing-3);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text-soft);
	outline-color: var(--color-focus);
	cursor: pointer;
}
.review-button:hover,
.review-button:focus-visible {
	color: var(--color-text);
}
.review-button:focus-visible {
	outline: 1px solid var(--color-focus);
}
.row {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr) 9rem 6rem 9rem;
	align-items: center;
	gap: var(--spacing-3);
	width: 100%;
	min-height: calc(var(--spacing-control) + var(--spacing-3));
	padding: var(--spacing-1_5) var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-align: left;
	outline: none;
	cursor: pointer;
}
.row:hover,
.row:focus-visible {
	color: var(--color-text);
}
.what {
	display: flex;
	flex-direction: column;
	min-width: 0;
}
.title,
.meta,
.words {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.title {
	color: var(--color-text);
}
.meta {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.mono {
	font-family: var(--font-mono);
}
.review,
.checks,
.action {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	min-width: 0;
}
.action {
	justify-content: flex-end;
	padding: 0 var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	height: var(--spacing-control);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.dot {
	flex: none;
	width: var(--spacing-2);
	height: var(--spacing-2);
	border-radius: 9999px;
	background: var(--color-text-muted);
}
.dot.good {
	background: var(--color-tone-green);
}
.dot.bad {
	background: var(--color-tone-red);
}
.dot.wait {
	background: var(--color-tone-blue);
}
.dot.attention {
	background: var(--color-state-attention);
}
.muted {
	color: var(--color-text-muted);
}
.note,
.problem {
	padding: var(--spacing-3);
	color: var(--color-text-muted);
}
.problem {
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
/* Narrow: the review and the checks are their icons, and the button is its icon. */
@container requests (max-width: 540px) {
	.row {
		grid-template-columns: auto minmax(0, 1fr) auto auto auto;
		gap: var(--spacing-2);
	}
	.review .words,
	.checks .words,
	.action .words {
		display: none;
	}
	.action {
		padding: 0 var(--spacing-1_5);
	}
}
</style>
