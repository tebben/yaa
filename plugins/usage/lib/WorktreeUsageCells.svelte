<script lang="ts">
import {
	formatCost,
	formatCount,
	formatTime,
	outputTokens,
	totalTokens,
	type UsageFigures,
	usageDetail,
} from "./figures.ts";

// Agent time, input, output, total tokens and cost for one worktree or the
// project total, as five cells of the row's grid.
let { usage }: { usage: UsageFigures | undefined } = $props();
const tokens = $derived(usage?.tokens ?? null);
</script>

<span class="num">{usage ? formatTime(usage.agentTime) : "—"}</span>
<span class="num">{tokens ? formatCount(tokens.input) : "—"}</span>
<span class="num">{tokens ? formatCount(outputTokens(tokens)) : "—"}</span>
<span class="num" title={usage ? usageDetail(usage) : undefined}
	>{tokens ? formatCount(totalTokens(tokens)) : "—"}</span
>
<span
	class="num"
	title={usage?.unpriced ? "Some of its models have no price" : undefined}
	>{usage ? formatCost(usage) : "—"}</span
>

<style>
.num {
	font-family: var(--font-mono);
	font-variant-numeric: tabular-nums;
	text-align: right;
	white-space: nowrap;
}
</style>
