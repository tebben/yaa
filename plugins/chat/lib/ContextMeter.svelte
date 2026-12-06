<script lang="ts">
import type { contextSummary } from "./context-summary.ts";

// A ring as full as the agent's context. Pointing at it says how full, what
// the session cost and what is loaded.
let { summary }: { summary: NonNullable<ReturnType<typeof contextSummary>> } =
	$props();
</script>

<span
	class="meter"
	role="img"
	aria-label={summary.detail}
	title={summary.detail}
>
	<svg viewBox="0 0 16 16" aria-hidden="true">
		<circle class="track" cx="8" cy="8" r="6" />
		<circle
			class="used"
			cx="8"
			cy="8"
			r="6"
			pathLength="100"
			stroke-dasharray={`${Math.min(summary.percent, 100)} 100`}
		/>
	</svg>
	{summary.shown}
</span>

<style>
.meter {
	display: flex;
	flex: none;
	align-items: center;
	justify-content: center;
	gap: var(--spacing-1);
	min-width: var(--spacing-control);
	height: var(--spacing-control);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	font-variant-numeric: tabular-nums;
}

svg {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
	/* The arc starts at the top. */
	transform: rotate(-90deg);
}

circle {
	fill: none;
	stroke-width: 2.2;
}

.track {
	stroke: color-mix(
		in srgb,
		var(--color-text-muted) 45%,
		var(--color-border-strong)
	);
}

.used {
	stroke: var(--color-accent);
	stroke-linecap: round;
}
</style>
