<script lang="ts">
import MessageCircle from "@lucide/svelte/icons/message-circle";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
import { Icon, IconButton } from "@yaa/ui";
import type { LimitCard } from "./limits.ts";

// Every subscription's limits on the worktree's machine: a bar a window,
// grouped by agent and by group of models.
let {
	machine,
	cards,
	updated,
	problem,
	refreshing,
	onrefresh,
}: {
	machine: string;
	cards: readonly LimitCard[];
	updated: string | undefined;
	problem: string | undefined;
	refreshing: boolean;
	onrefresh: () => void;
} = $props();
</script>

<div class="head">
	<span class="title">Subscription limits</span>
	<span class="muted">· {machine}</span>
	<span class="end">
		<IconButton
			icon={RefreshCw}
			label="Read the limits again"
			spinning={refreshing}
			disabled={refreshing}
			size="row"
			onclick={onrefresh}
		/>
	</span>
</div>
<div class="agents">
	{#each cards as card (card.provider)}
		<section>
			<p class="agent">
				{card.title}
				{#if card.plan}
					<span class="muted">{card.plan}</span>
				{/if}
				{#if card.chat}
					<span class="chat muted"><Icon icon={MessageCircle} />this chat</span>
				{/if}
			</p>
			{#if card.state === "read"}
				<div class="windows">
					{#each card.groups as group (group.name)}
						{#if group.name}
							<p class="group">{group.name}</p>
						{/if}
						{#each group.rows as row (row.name)}
							<div class={["row", row.level]}>
								<span class="name">{row.name}</span>
								<span class="bar"
									><span style:width="{row.used * 100}%"></span></span
								>
								<span class="percent">{row.percent}</span>
								<span class="reset">{row.reset}</span>
							</div>
						{/each}
					{/each}
				</div>
				{#if card.extra}
					<p class="muted">{card.extra}</p>
				{/if}
			{:else if card.state === "failed"}
				<p class="failed">
					<Icon icon={TriangleAlert} />
					<span>{card.problem}</span>
				</p>
			{:else}
				<p class="muted">No subscription limits to show.</p>
			{/if}
		</section>
	{/each}
</div>
{#if problem || updated}
	<p class="foot">{problem ?? updated}</p>
{/if}

<style>
.head,
.agent,
.failed,
.chat {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
}

.head {
	padding: var(--spacing-1) var(--spacing-1) var(--spacing-1) var(--spacing-3);
	border-bottom: 1px solid var(--color-border-strong);
}

.title,
.agent {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}

.end,
.chat {
	margin-left: auto;
}

.muted,
.group,
.foot {
	color: var(--color-text-muted);
	font-weight: normal;
}

/* One grid for every agent's windows, so all the bars line up; a section
   and its windows take its columns. */
.agents {
	display: grid;
	grid-template-columns: max-content 1fr max-content max-content;
	column-gap: var(--spacing-2);
}

section,
.windows {
	display: grid;
	grid-column: 1 / -1;
	grid-template-columns: subgrid;
}

section {
	padding: var(--spacing-2) var(--spacing-3);
}

section > p {
	grid-column: 1 / -1;
}

section + section {
	border-top: 1px solid var(--color-border-strong);
}

.agent {
	margin-bottom: var(--spacing-1);
}

.windows {
	align-items: center;
	font-variant-numeric: tabular-nums;
}

.group {
	grid-column: 1 / -1;
	margin-top: var(--spacing-1_5);
	font-size: var(--text-2xs);
}

.row {
	display: contents;
}

.row > span {
	line-height: var(--spacing-row);
}

.name {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.bar {
	height: var(--spacing-1);
	overflow: hidden;
	border-radius: var(--radius-chip);
	background: var(--color-border-strong);
}

.bar span {
	display: block;
	height: 100%;
	border-radius: inherit;
	background: var(--color-accent);
}

.percent,
.reset {
	text-align: right;
}

.percent {
	color: var(--color-text);
}

.reset {
	color: var(--color-text-muted);
	white-space: nowrap;
}

.warning .percent {
	color: var(--color-state-attention);
}

.warning .bar span {
	background: var(--color-state-attention);
}

.reached .percent {
	color: var(--color-state-error);
}

.reached .bar span {
	background: var(--color-state-error);
}

.failed {
	align-items: flex-start;
	color: var(--color-text-muted);
}

.failed :global(svg) {
	flex: none;
	margin-top: var(--spacing-0_5);
	color: var(--color-state-attention);
}

.foot {
	padding: var(--spacing-1_5) var(--spacing-3);
	border-top: 1px solid var(--color-border-strong);
	font-size: var(--text-2xs);
}
</style>
