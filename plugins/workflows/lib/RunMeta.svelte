<script lang="ts">
import type { WorkflowRun } from "@yaa/contracts/workflow-run";
import { type RunUsage, span } from "../runs.ts";
import RunOrigin from "./RunOrigin.svelte";
import { createRunUsage } from "./run-usage.svelte.ts";

// The line under a run's timeline: what started it, when, how long it took,
// what its agents used, its change request and whether its file changed.
let {
	run,
	now,
	onrun,
	readUsage,
}: {
	run: WorkflowRun;
	now: number;
	onrun?: ((run: string) => void) | undefined;
	readUsage: () => Promise<RunUsage>;
} = $props();

const usage = createRunUsage(
	() => run,
	() => readUsage(),
);
</script>

<p class="meta">
	<RunOrigin {run} {onrun} />
	· {new Date(run.startedAt).toLocaleString()} ·
	{span((run.endedAt ?? now) - run.startedAt)}
	{#if usage.line !== ""}
		· {usage.line}
	{/if}
	{#if run.change}
		· <a href={run.change.url}>#{run.change.number}</a>
	{/if}
	{#if run.definitionChanged}
		· the workflow's file changed since, this run keeps its own
	{/if}
</p>

<style>
.meta {
	margin: 0;
	padding: var(--spacing-3);
	border-top: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.meta a {
	color: var(--color-accent);
}
</style>
