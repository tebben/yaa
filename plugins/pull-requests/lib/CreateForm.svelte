<script lang="ts">
import GitBranch from "@lucide/svelte/icons/git-branch";
import GitPullRequest from "@lucide/svelte/icons/git-pull-request";
import Info from "@lucide/svelte/icons/info";
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { Button, Icon, IconButton, Switch, TextArea, TextField } from "@yaa/ui";
import PushStatus from "./PushStatus.svelte";
import type { PullRequestPanel } from "./pull-request-panel.svelte.ts";
import ReviewFirst from "./ReviewFirst.svelte";

// The new request: title and description, which a model can write from what
// is typed, the branch it goes into and whether it is a draft.
let {
	pr,
	keys,
}: { pr: PullRequestPanel; keys: (command: string) => readonly string[] } =
	$props();
const primary = $derived(pr.primary);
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

<div class="bar">
	<Icon icon={GitBranch} class="size-3.5" />
	<span class="branches"
		>{pr.branch} <span class="muted">→ {pr.target}</span></span
	>
	<span class="muted count">
		{pr.commits === 1 ? "1 commit" : `${pr.commits} commits`}
	</span>
</div>

<div class="form">
	<div>
		<span class="label">Title</span>
		<TextField
			bind:value={() => pr.title, (value) => (pr.title = value ?? "")}
			placeholder="What the request does"
			aria-label="Title"
		/>
	</div>
	<div>
		<span class="label">Description</span>
		<TextArea
			aria-label="Description"
			placeholder="Why, and what to look at"
			readonly={pr.generating}
			action={generate}
			bind:value={
				() => pr.description,
				(value) => (pr.description = value ?? "")
			}
		/>
	</div>
	<div class="options">
		<div class="grow">
			<span class="label">Into</span>
			<TextField
				bind:value={() => pr.target, (value) => (pr.target = value ?? "")}
				aria-label="Target branch"
			/>
		</div>
		<div class="draft">
			<Switch
				checked={pr.draft}
				label="Draft"
				onchange={(checked) => (pr.draft = checked)}
			/>
			<span>Draft</span>
		</div>
	</div>
</div>

<div class="foot">
	<PushStatus {pr} />
	<ReviewFirst {pr} />
	{#if primary?.blocked}
		<p class="reason">
			<Icon icon={Info} class="size-3.5" />
			{primary.blocked}
		</p>
	{:else if pr.unpushed === null}
		<p class="reason">
			<Icon icon={Info} class="size-3.5" />
			{pr.branch} is not published yet. It will be published when you create the
			{pr.source.terms.singular}.
		</p>
	{:else if pr.unpushed}
		<p class="reason">
			<Icon icon={Info} class="size-3.5" />
			{pr.unpushed === 1
				? "1 commit is not pushed yet. It"
				: `${pr.unpushed} commits are not pushed yet. They`}
			will be pushed when you create the {pr.source.terms.singular}.
		</p>
	{/if}
	{#if primary}
		<Button
			variant="primary"
			disabled={pr.busy || primary.blocked !== undefined}
			onclick={pr.submit}
			title={primary.blocked || undefined}
		>
			{#if pr.busy}
				<Icon icon={LoaderCircle} spin class="size-3.5" />
			{:else}
				<Icon icon={GitPullRequest} class="size-3.5" />
			{/if}
			{primary.label}
		</Button>
	{/if}
</div>

<style>
.bar {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	min-height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	color: var(--color-text-soft);
}
.branches {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	font-family: var(--font-mono);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.muted {
	color: var(--color-text-muted);
}
.count {
	font-size: var(--text-xs);
}
.form {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-3);
	min-height: 0;
	padding: var(--spacing-3);
	overflow: hidden auto;
}
.label {
	display: block;
	margin-bottom: var(--spacing-1);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	font-weight: var(--font-weight-medium);
}
.options {
	display: flex;
	align-items: flex-end;
	gap: var(--spacing-3);
}
.grow {
	flex: 1;
	min-width: 0;
}
.draft {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	height: var(--spacing-control);
}
.foot {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--spacing-2);
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
.reason {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
