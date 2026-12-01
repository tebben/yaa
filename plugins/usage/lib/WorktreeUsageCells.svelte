<script lang="ts">
import {
	formatCount,
	formatTime,
	type UsageFigures,
	usageDetail,
} from "./figures.ts";

// Agent time and tokens (with cached reads apart) for one worktree or the
// project total.
let { usage }: { usage: UsageFigures | undefined } = $props();
const tokens = $derived(usage?.tokens ?? null);
</script>

<span class="num">{usage ? formatTime(usage.agentTime) : "—"}</span>
<span class="num" title={usage ? usageDetail(usage) : undefined}>
	{#if tokens}
		<span>{formatCount(tokens.input + tokens.output)}</span>
		{#if tokens.cached > 0}
			<span class="cached">{formatCount(tokens.cached)} cached</span>
		{/if}
	{:else}
		<span class="muted">—</span>
	{/if}
</span>

<style>
.num {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	font-family: var(--font-mono);
	font-variant-numeric: tabular-nums;
	text-align: right;
}
.cached,
.muted {
	color: var(--color-text-muted);
	font-size: var(--text-3xs);
}
</style>
