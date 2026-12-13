<script lang="ts">
import { ago } from "@yaa/ui";
import { navPrimary, navRow } from "@yaa/ui/focus";
import {
	describeTrigger,
	eventLine,
	fireTime,
	outcomeLine,
} from "../triggers.ts";
import ArmRow from "./ArmRow.svelte";
import type { WorkflowsSection } from "./section.svelte.ts";

// The Triggers page: each workflow with triggers in each project, armed or
// not, with its next time; the sensors polling; and the latest app events
// with what each started or why it started nothing.
let { section }: { section: WorkflowsSection } = $props();
const feed = $derived(section.triggers);
</script>

<section class="triggers" aria-label="Triggers">
	<header class="head"><h1 class="title">Triggers</h1></header>
	<div class="body">
		<p class="text">
			A trigger starts its workflow only in the projects you arm it in. Runs
			that start by themselves ask before they push, unless you let them, and
			wait as Queued past the limit set under Settings, Workflows.
		</p>
		<h2 class="heading">Workflows with triggers</h2>
		{#each feed.triggers as entry (`${entry.project}:${entry.scope}:${entry.workflow}`)}
			<div class="item">
				<button
					type="button"
					class="yaa-row link"
					onclick={() => section.openWorkflow(entry)}
					{@attach navRow}
					{@attach navPrimary}
				>
					<span class="name">{entry.name}</span>
					<span class="muted">
						{entry.triggers
							.map((trigger) => describeTrigger(trigger, section.feed.catalog))
							.join(" · ")}
						{#if entry.next !== null}
							· next {fireTime(entry.next)}
						{/if}
						{#if entry.lastFired !== null}
							· last {ago(entry.lastFired, section.now)}
						{/if}
					</span>
				</button>
				<ArmRow
					{entry}
					label={section.projectName(entry.project)}
					onarm={(armed, push) => feed.arm(entry, armed, push)}
				/>
			</div>
		{:else}
			<p class="text muted">
				No workflow has triggers yet. Add Keep the ticket's status from a
				template, or give a workflow a schedule or an event.
			</p>
		{/each}
		{#if feed.sensors.length > 0}
			<h2 class="heading">Sensors</h2>
			{#each feed.sensors as sensor (sensor.project)}
				<p class="line">
					<span class="name">{section.projectName(sensor.project)}</span>
					<span class="muted">
						Issues assigned to you ·
						{sensor.lastPoll === null
							? "not read yet"
							: `read ${ago(sensor.lastPoll, section.now)}`}
					</span>
					{#if sensor.error !== null}
						<span class="error">{sensor.error}</span>
					{/if}
				</p>
			{/each}
		{/if}
		<h2 class="heading">Latest events</h2>
		{#each feed.events as logged (logged.id)}
			<div class="event">
				<p class="line">
					<span class="name">{logged.event.type}</span>
					<span class="muted">
						{logged.event.project === null
							? ""
							: `${section.projectName(logged.event.project)} · `}{eventLine(
							logged.event,
						)}
						· {ago(logged.at, section.now)}
					</span>
				</p>
				{#each logged.outcomes as outcome, index (index)}
					{#if outcome.run !== null}
						{@const run = outcome.run}
						<button
							type="button"
							class="outcome started"
							onclick={() => section.openRun(run)}
						>
							{outcomeLine(outcome)}
						</button>
					{:else}
						<p class="outcome">{outcomeLine(outcome)}</p>
					{/if}
				{/each}
			</div>
		{:else}
			<p class="text muted">No events since yaa started.</p>
		{/each}
	</div>
</section>

<style>
.triggers {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.head {
	display: flex;
	flex: none;
	align-items: center;
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-4);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}
.title {
	margin: 0;
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}
.body {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-2);
	width: var(--spacing-settings-page);
	max-width: 100%;
	min-height: 0;
	margin: 0 auto;
	padding: var(--spacing-4);
	overflow-y: auto;
}
.heading {
	margin: var(--spacing-3) 0 0;
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
	font-weight: var(--font-weight-semibold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.text {
	margin: 0;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
.item,
.event {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	padding: var(--spacing-2) 0;
	border-bottom: 1px solid
		color-mix(in srgb, var(--color-border) 75%, transparent);
}
.link {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: var(--spacing-0_5);
	padding: var(--spacing-1) 0;
	text-align: left;
}
.line {
	display: flex;
	align-items: baseline;
	gap: var(--spacing-2);
	margin: 0;
	min-width: 0;
}
.name {
	flex: none;
	color: var(--color-text);
	font-size: var(--text-sm);
}
.muted {
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
}
.error,
.outcome {
	margin: 0;
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.error {
	color: var(--color-state-error);
}
.outcome {
	padding-left: var(--spacing-3);
	text-align: left;
}
.started {
	color: var(--color-accent);
}
</style>
