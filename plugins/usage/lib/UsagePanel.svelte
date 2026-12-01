<script lang="ts">
import type { ProjectPanelProps } from "@yaa/plugin-api/ui";
import { Segmented } from "@yaa/ui";
import { untrack } from "svelte";
import { RANGE_OPTIONS } from "./overview.ts";
import { createUsagePanel } from "./usage-panel.svelte.ts";

let { panel }: ProjectPanelProps = $props();
const state = createUsagePanel(untrack(() => panel));
</script>

<section class="usage" aria-label="Usage">
	<div class="bar">
		<span class="label">By model</span>
		<Segmented
			value={state.range}
			options={RANGE_OPTIONS}
			label="Time range"
			onchange={state.setRange}
		/>
	</div>
	<div class="body">
		{#if state.loaded && state.items.length === 0}
			<p class="note">No usage in this range.</p>
		{:else}
			<ul>
				{#each state.items as item (item.key)}
					<li class="item">
						<div class="top">
							<span class="name">{item.name}</span>
							<span class="time">{item.time}</span>
						</div>
						<div class="track" aria-hidden="true">
							<div class="fill" style:--share={item.share}></div>
						</div>
						<p class="tokens">{item.tokens}</p>
					</li>
				{/each}
			</ul>
			{#if state.items.length > 0}
				<div class="total">
					<div class="top">
						<span class="name">Total</span>
						<span class="time">{state.totalTime}</span>
					</div>
					{#if state.totalTokens}
						<p class="tokens">{state.totalTokens}</p>
					{/if}
				</div>
			{/if}
		{/if}
	</div>
	{#if state.problem}
		<p class="problem" role="alert">{state.problem}</p>
	{/if}
</section>

<style>
.usage {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
}
.bar {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-2);
	min-height: var(--spacing-panel-header);
	padding: var(--spacing-1) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.label {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.body {
	flex: 1;
	min-height: 0;
	overflow: hidden auto;
	padding: var(--spacing-3);
}
ul {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
}
.item,
.total {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}
.top {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: var(--spacing-2);
	font-size: var(--text-sm);
}
.name {
	min-width: 0;
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.time {
	flex: none;
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-variant-numeric: tabular-nums;
}
.track {
	height: 0.25rem;
	overflow: hidden;
	border-radius: var(--radius-chip);
	background: var(--color-border);
}
.fill {
	width: var(--share);
	height: 100%;
	border-radius: var(--radius-chip);
	background: var(--color-accent);
}
.tokens,
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-family: var(--font-mono);
}
.note {
	font-family: var(--font-sans);
}
.total {
	margin-top: var(--spacing-3);
	padding-top: var(--spacing-2_5);
	border-top: 1px solid var(--color-border);
	font-weight: var(--font-weight-medium);
}
.problem {
	padding: var(--spacing-2) var(--spacing-3);
	color: var(--color-state-error);
	font-size: var(--text-xs);
}
</style>
