<script lang="ts">
import type { StatusGroup } from "../board.ts";

// The statuses with how many tickets each has, as switches: the tickets of
// one that is off are left out of the list and the board.
let {
	statuses,
	ontoggle,
}: {
	statuses: readonly (StatusGroup & { shown: boolean })[];
	ontoggle: (status: string) => void;
} = $props();
</script>

<div class="strip">
	{#each statuses as status (status.name)}
		<button
			type="button"
			class={["chip", status.category, status.shown && "on"]}
			aria-pressed={status.shown}
			title={status.shown ? `Hide ${status.name}` : `Show ${status.name}`}
			onclick={() => ontoggle(status.name)}
		>
			<span class="dot"></span>
			{status.name}
			<span class="count">{status.tickets.length}</span>
		</button>
	{/each}
</div>

<style>
.strip {
	display: flex;
	flex: none;
	flex-wrap: wrap;
	gap: var(--spacing-1_5);
	padding: var(--spacing-2) var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}
.chip {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	height: calc(var(--spacing-control) - var(--spacing-1));
	padding: 0 var(--spacing-2);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	outline-color: var(--color-focus);
}
.chip.on {
	border-color: var(--color-border-strong);
	background: var(--color-selection);
	color: var(--color-text);
}
.chip:hover {
	color: var(--color-text);
}
.dot {
	width: 6px;
	height: 6px;
	border-radius: 50%;
	background: var(--color-text-muted);
}
.in-progress .dot {
	background: var(--color-tone-blue);
}
.done .dot {
	background: var(--color-tone-green);
}
.count {
	font-family: var(--font-mono);
	font-size: var(--text-3xs);
	color: var(--color-text-muted);
}
</style>
