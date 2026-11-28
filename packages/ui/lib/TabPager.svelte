<script lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/svelte";
import Icon from "./Icon.svelte";

// Beside a strip too narrow for its tabs: how many are out of sight on each
// side, each count a button that brings the next ones in.
let {
	before,
	after,
	onpage,
}: {
	before: number;
	after: number;
	onpage: (step: 1 | -1) => void;
} = $props();

const label = (count: number, side: string) =>
	`Show more tabs, ${count} to the ${side}`;
</script>

<div class="pager">
	<button
		type="button"
		aria-label={label(before, "left")}
		disabled={before === 0}
		onclick={() => onpage(-1)}
	>
		<Icon icon={ChevronLeft} />
		<span>{before}</span>
	</button>
	<button
		type="button"
		aria-label={label(after, "right")}
		disabled={after === 0}
		onclick={() => onpage(1)}
	>
		<span>{after}</span>
		<Icon icon={ChevronRight} />
	</button>
</div>

<style>
.pager {
	display: flex;
	flex: none;
	align-items: center;
	padding: 0 var(--spacing-0_5);
	border-left: 1px solid var(--color-border);
}

/* One width whatever the count, so the tabs beside it stay put. */
button {
	display: flex;
	justify-content: center;
	align-items: center;
	width: var(--spacing-pager);
	height: var(--spacing-control);
	border-radius: var(--radius-control);
	color: var(--color-text-soft);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	outline: none;
}

button:disabled {
	color: var(--color-text-muted);
	opacity: 0.5;
}

button:hover:not(:disabled),
button:focus-visible:not(:disabled) {
	background: var(--color-hover);
	color: var(--color-text);
}

button :global(svg) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}
</style>
