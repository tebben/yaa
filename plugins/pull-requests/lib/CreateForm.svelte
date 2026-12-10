<script lang="ts">
import CircleDot from "@lucide/svelte/icons/circle-dot";
import CloudUpload from "@lucide/svelte/icons/cloud-upload";
import GitBranch from "@lucide/svelte/icons/git-branch";
import GitCommitHorizontal from "@lucide/svelte/icons/git-commit-horizontal";
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import Info from "@lucide/svelte/icons/info";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import { Button, Icon, IconButton, Select, Switch, TextArea } from "@yaa/ui";
import LeadButton from "./LeadButton.svelte";
import PushStatus from "./PushStatus.svelte";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";
import ReviewFirst from "./ReviewFirst.svelte";

// The new request as it will read: where it goes, its title and description,
// which a model can write from what is typed, its commits and the issue it
// closes. Before the branch has commits, what to do first.
let {
	pr,
	keys,
}: { pr: PullRequestPanel; keys: (command: string) => readonly string[] } =
	$props();
const primary = $derived(pr.primary);
const options = $derived(
	pr.targets.map((name) => ({ value: name, label: name })),
);
</script>

{#snippet generate()}
	<IconButton
		size="row"
		icon={pr.generating ? LoaderCircle : Sparkles}
		spinning={pr.generating}
		label={pr.generating
			? "Generating the title and description"
			: "Generate the title and description, following what is typed"}
		shortcut={keys("pull-requests.request.generate")}
		disabled={!pr.canGenerate()}
		onclick={pr.generate}
	/>
{/snippet}

{#if pr.empty}
	<div class="empty">
		<span class="mark"><Icon icon={GitPullRequest} class="size-4" /></span>
		<b>Nothing to propose yet</b>
		<p>
			{pr.branch} has no commits beyond {pr.target}.
			{#if pr.uncommitted > 0}
				Commit the
				{pr.uncommitted === 1
					? "changed file"
					: `${pr.uncommitted} changed files`}
				first.
			{/if}
		</p>
	</div>
	{#if pr.lead}
		<div class="foot"><LeadButton {pr} /></div>
	{/if}
{:else}
	<div class="route">
		<span class="chip">
			<Icon icon={GitBranch} class="size-3.5" />
			<span class="cut">{pr.branch}</span>
		</span>
		<span class="muted">→</span>
		<span class="target">
			<Select
				label="Target branch"
				value={pr.target}
				{options}
				onchange={(value) => (pr.target = value)}
			/>
		</span>
		<span class="grow"></span>
		<span class="muted count">
			{pr.commits === 1 ? "1 commit" : `${pr.commits} commits`}
		</span>
	</div>

	<div class="body">
		<div class="compose">
			<input
				class="title"
				placeholder="Title: what the {pr.source.terms.singular} does"
				aria-label="Title"
				spellcheck="false"
				{@attach pr.attachTitle}
				bind:value={() => pr.title, (value) => (pr.title = value)}
			>
			<TextArea
				aria-label="Description"
				placeholder="Why, and what to look at. Markdown."
				readonly={pr.generating}
				action={generate}
				bind:value={
					() => pr.description,
					(value) => (pr.description = value ?? "")
				}
			/>
		</div>

		{#if pr.subjects.length > 0}
			<p class="section">
				<span class="grow">Commits</span><span class="muted">{pr.commits}</span>
			</p>
			<ol class="commits">
				{#each pr.subjects as subject, index (index)}
					<li>
						<Icon icon={GitCommitHorizontal} class="size-3.5" />
						<span class="cut">{subject}</span>
					</li>
				{/each}
			</ol>
		{/if}

		{#if pr.issue}
			<p class="issue">
				<Icon icon={CircleDot} class="size-3.5" />
				<span class="key">{issueLabel(pr.issue.key)}</span>
				<span class="cut grow">{pr.issue.title}</span>
				<span class="muted note">closes on merge</span>
			</p>
		{/if}
	</div>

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
{/if}

<style>
.route {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	min-height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	white-space: nowrap;
}
.chip {
	display: inline-flex;
	min-width: 0;
	align-items: center;
	gap: var(--spacing-1);
	height: var(--spacing-control);
	padding: 0 var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.target {
	flex: none;
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.count {
	font-size: var(--text-xs);
}
.muted {
	color: var(--color-text-muted);
}
.grow {
	flex: 1;
	min-width: 0;
}
.cut {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow: hidden auto;
}
.compose {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.title {
	width: 100%;
	padding: var(--spacing-1) var(--spacing-2);
	border: 1px solid transparent;
	border-radius: var(--radius-control);
	background: transparent;
	color: var(--color-text);
	font-size: var(--text-lg);
	font-weight: var(--font-weight-medium);
	outline: none;
}
.title:hover {
	border-color: var(--color-border-strong);
}
.title:focus {
	border-color: var(--color-focus);
}
.title::placeholder {
	color: var(--color-text-muted);
	font-weight: normal;
}
.section {
	display: flex;
	align-items: center;
	height: var(--spacing-row);
	padding: var(--spacing-2) var(--spacing-3) 0;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
	text-transform: uppercase;
}
.commits li {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	height: var(--spacing-row);
	padding: 0 var(--spacing-3);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.commits li :global(svg) {
	flex: none;
	color: var(--color-text-muted);
}
.issue {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	height: var(--spacing-control);
	margin: var(--spacing-2) var(--spacing-3);
	padding: 0 var(--spacing-2);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	font-size: var(--text-sm);
}
.issue :global(svg),
.key {
	flex: none;
	color: var(--color-tone-blue);
}
.key {
	font-family: var(--font-mono);
	font-size: var(--text-xs);
}
.note {
	flex: none;
	font-size: var(--text-xs);
}
.empty {
	display: flex;
	flex: 1;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: var(--spacing-2);
	padding: var(--spacing-4);
	text-align: center;
}
.empty p {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.mark {
	display: flex;
	align-items: center;
	justify-content: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	border-radius: var(--radius-control);
	background: var(--color-accent-soft);
	color: var(--color-accent);
}
b {
	font-weight: var(--font-weight-medium);
}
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
.row .grow {
	display: flex;
}
.row .grow :global(button) {
	flex: 1;
	min-width: 0;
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
