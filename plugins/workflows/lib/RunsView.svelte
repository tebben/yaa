<script lang="ts">
import RunFilters from "./RunFilters.svelte";
import RunPage from "./RunPage.svelte";
import RunRow from "./RunRow.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";

// The Inbox or the Runs: the list at the left, newest first (the Inbox
// oldest first), the run picked on its page beside it.
let { section }: { section: WorkflowsSection } = $props();
const inInbox = $derived(section.place.kind === "inbox");
</script>

<div class="runs">
	<section class="list" aria-label={inInbox ? "Inbox" : "Runs"}>
		<header class="head">
			<h1 class="title">{inInbox ? "Inbox" : "Runs"}</h1>
		</header>
		{#if !inInbox}
			<RunFilters {section} />
		{/if}
		<div class="rows">
			{#each section.listed as run (run.id)}
				<RunRow
					{run}
					project={section.projectName(run.project)}
					selected={section.opened?.id === run.id}
					onclick={() => section.openRun(run.id)}
				/>
			{:else}
				<p class="empty">
					{inInbox
						? "Nothing waits on you."
						: !section.feed.loaded
							? "Reading the runs…"
							: section.feed.runs.length > 0
								? "No run matches these filters."
								: "No runs here. Start one with Run a workflow in a project."}
				</p>
			{/each}
		</div>
	</section>
	<div class="page">
		{#if section.opened}
			{@const run = section.opened}
			{#key run.id}
				<RunPage
					{run}
					now={section.now}
					catalog={section.feed.catalog}
					view={section.view}
					handlers={{
						onopen: section.openWorktree,
						onrun: section.openRun,
						onact: (action, from) => section.feed.act(run.id, action, from),
						onanswer: (values, reply) =>
							section.feed.answer(run, values, reply),
						onedit: (definition) => section.feed.editStep(run, definition),
						readUsage: () => section.feed.usage(run.id),
					}}
				/>
			{/key}
		{:else}
			<p class="empty">Pick a run to see its steps.</p>
		{/if}
	</div>
</div>

<style>
.runs {
	display: grid;
	grid-template-columns: minmax(16rem, 2fr) minmax(0, 5fr);
	height: 100%;
	min-height: 0;
}
.list {
	display: flex;
	flex-direction: column;
	min-height: 0;
	border-right: 1px solid var(--color-border);
}
.head {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2) 0 var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}
.title {
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}
.rows {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
}
.page {
	min-width: 0;
	min-height: 0;
}
.empty {
	margin: 0;
	padding: var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
</style>
