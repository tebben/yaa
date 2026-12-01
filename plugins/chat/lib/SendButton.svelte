<script lang="ts">
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import Square from "@lucide/svelte/icons/square";
import { Icon } from "@yaa/ui";

// Send, which becomes stop while the agent works; when a follow-up is being
// written during a running turn, queue sits beside stop.
let {
	running,
	queueing,
	canSend,
	hint,
	onsend,
	onstop,
}: {
	running: boolean;
	// Whether sending queues behind a running turn rather than starting one.
	queueing: boolean;
	canSend: boolean;
	// Send's key, for the tooltip.
	hint: string | undefined;
	onsend: () => void;
	onstop: () => void;
} = $props();

const sendLabel = $derived(queueing ? "Queue" : "Send");
const sendTitle = $derived(
	hint === undefined ? sendLabel : `${sendLabel} (${hint})`,
);
</script>

<div class="actions">
	{#if running}
		<button
			type="button"
			class={["stop", canSend && "secondary"]}
			aria-label="Stop"
			title="Stop"
			onclick={onstop}
		>
			<Icon icon={Square} />
		</button>
	{/if}
	{#if !running || canSend}
		<button
			type="button"
			class="primary"
			disabled={!canSend}
			aria-label={sendLabel}
			title={sendTitle}
			onclick={onsend}
		>
			<Icon icon={ArrowUp} />
		</button>
	{/if}
</div>

<style>
.actions {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
}

button {
	display: grid;
	place-items: center;
	width: var(--spacing-control);
	height: var(--spacing-control);
	border-radius: var(--radius-control);
	outline-color: var(--color-focus);
}

.stop {
	background: var(--color-selection);
	color: var(--color-text);
}

.stop:hover {
	filter: brightness(1.1);
}

.stop.secondary {
	background: var(--color-pressed);
	color: var(--color-text-soft);
}

.stop.secondary:hover {
	background: var(--color-selection);
	color: var(--color-text);
	filter: none;
}

.stop :global(svg) {
	width: var(--spacing-2_5);
	height: var(--spacing-2_5);
	fill: currentColor;
}

.primary {
	background: var(--color-accent);
	color: var(--color-chrome);
}

.primary:hover {
	filter: brightness(1.1);
}

.primary:disabled {
	background: var(--color-pressed);
	color: var(--color-text-muted);
	cursor: default;
}

.primary:disabled:hover {
	filter: none;
}

.primary :global(svg) {
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
}
</style>
