<script lang="ts">
import { requestLabel } from "@yaa/contracts/change-requests";
import { issueLabel } from "@yaa/contracts/issue-tracker";
import { modelName } from "@yaa/contracts/model-name";
import { Button, Kbd, Modal, RequestIcon } from "@yaa/ui";
import DetailsModels from "./DetailsModels.svelte";
import type { DetailsView } from "./details.ts";
import {
	formatCost,
	formatCount,
	formatMoment,
	formatTime,
	totalTokens,
} from "./figures.ts";
import { statusLabel } from "./overview.ts";
import StateDot from "./StateDot.svelte";

// What a worktree used in the chosen range, over its row
// (docs/decisions/0105-worktree-details-modal.md).
let {
	details,
	onclose,
	onopen,
}: { details: DetailsView; onclose: () => void; onopen: () => void } = $props();
const row = $derived(details.row);
const usage = $derived(details.usage);
const prices = $derived(
	`Prices: LiteLLM list, refreshed daily${
		usage && usage.unpriced > 0
			? ` · ${usage.unpriced} ${usage.unpriced === 1 ? "model" : "models"} unpriced`
			: ""
	}`,
);
const percent = (share: number) => `${Math.round(share * 100)}%`;
const tiles = $derived.by(() => {
	if (usage === undefined) return [];
	const tokens = usage.total.tokens;
	return [
		{
			label: "Cost",
			value: formatCost(usage.total),
			note: "API-rate estimate",
		},
		{
			label: "Total tokens",
			value: tokens ? formatCount(totalTokens(tokens)) : "—",
		},
		{
			label: "Agent time",
			value: formatTime(usage.total.agentTime),
			note: `over ${usage.turns} ${usage.turns === 1 ? "turn" : "turns"}`,
		},
		{
			label: "Cache hit",
			value: usage.cacheHit === undefined ? "—" : percent(usage.cacheHit),
			note: "of input read cached",
		},
		{ label: "Chats", value: String(usage.chats) },
		{
			label: "Cost / turn",
			value:
				usage.costPerTurn === null ? "—" : `$${usage.costPerTurn.toFixed(2)}`,
		},
	];
});
const facts = $derived.by(() => {
	if (usage === undefined) return [];
	const top = usage.topModel;
	return [
		{ label: "Longest turn", value: formatTime(usage.longestTurn) },
		{
			label: "Agent time per turn",
			value:
				usage.timePerTurn === null
					? "—"
					: `${formatTime(usage.timePerTurn)} average`,
		},
		{
			label: "Most used model",
			value: top
				? `${top.model.model === null ? "Unknown model" : modelName(top.model.model)} (${percent(top.share)} of cost)`
				: "—",
		},
		{ label: "Branch", value: row.branch, mono: true },
		{ label: "Folder", value: row.path ?? "—", mono: true },
	];
});
</script>

<Modal label="{row.branch} details" {onclose}>
	<header>
		<div class="title">
			<StateDot state={row.state} label={statusLabel(row)} />
			<h2>{row.branch}</h2>
			<span class="chip">{statusLabel(row)}</span>
			<span class="spacer"></span>
			{#if row.kind !== "removed"}
				<Button onclick={onopen}>Open</Button>
			{/if}
			<Button onclick={onclose}>Close</Button>
		</div>
		<p class="meta">
			{#if details.request}
				<span class="request">
					<RequestIcon state={details.request.state} class="request-icon" />
					#{details.request.number} {requestLabel(details.request)}
				</span>
			{/if}
			{#if row.issue}
				<span>Started from {issueLabel(row.issue)}</span>
			{/if}
			{#if usage}
				<span
					>First turn {formatMoment(usage.firstStarted)} · last
					{formatMoment(usage.lastEnded)}</span
				>
			{/if}
		</p>
	</header>
	{#if usage === undefined}
		<p class="empty">No usage in this range.</p>
	{:else}
		<dl class="tiles">
			{#each tiles as tile (tile.label)}
				<div class="tile">
					<dt>{tile.label}</dt>
					<dd>{tile.value}</dd>
					{#if tile.note}
						<span class="note">{tile.note}</span>
					{/if}
				</div>
			{/each}
		</dl>
		<h3>By model</h3>
		<DetailsModels view={details} />
		<h3>Details</h3>
		<dl class="facts">
			{#each facts as fact (fact.label)}
				<div>
					<dt>{fact.label}</dt>
					<dd class={{ mono: fact.mono }}>{fact.value}</dd>
				</div>
			{/each}
		</dl>
	{/if}
	<footer>
		<span>{prices}</span>
		<span><Kbd keys={["Esc"]} /> close</span>
	</footer>
</Modal>

<style>
header {
	padding: var(--spacing-3) var(--spacing-4);
}
.title {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
h2 {
	font-family: var(--font-mono);
	font-size: var(--text-base);
	font-weight: var(--font-weight-medium);
}
.chip {
	padding: 0 var(--spacing-1_5);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-chip);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.spacer {
	flex: 1;
}
.meta {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-1) var(--spacing-4);
	margin-top: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
.request {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1);
}
.request :global(.request-icon) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}
.tiles {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
	border-block: 1px solid var(--color-border);
}
.tile {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-0_5);
	padding: var(--spacing-3) var(--spacing-4);
	border-right: 1px solid var(--color-border);
}
.tile:last-child {
	border-right: none;
}
dt,
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.tile dd {
	font-family: var(--font-mono);
	font-size: var(--text-lg);
	font-variant-numeric: tabular-nums;
}
h3 {
	padding: var(--spacing-3) var(--spacing-4) var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-weight: normal;
	letter-spacing: 0.04em;
	text-transform: uppercase;
}
.facts {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: var(--spacing-3) var(--spacing-4);
	padding: var(--spacing-2) var(--spacing-4) var(--spacing-4);
	font-size: var(--text-sm);
}
.facts dd {
	overflow-wrap: anywhere;
}
.mono {
	font-family: var(--font-mono);
}
.empty {
	padding: var(--spacing-4);
	color: var(--color-text-muted);
	font-size: var(--text-sm);
}
footer {
	display: flex;
	justify-content: space-between;
	gap: var(--spacing-3);
	padding: var(--spacing-2_5) var(--spacing-4);
	border-top: 1px solid var(--color-border);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
</style>
