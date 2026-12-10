<script lang="ts">
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import { Icon } from "@yaa/ui";

// What the agent is doing, so that a wait never looks like nothing running;
// `waiting` when it is the user who is waited for, as by an issue draft.
let { label, waiting = false }: { label: string; waiting?: boolean } = $props();
</script>

<p role="status" title={label} class={{ waiting }}>
	{#if waiting}
		<span class="dot"></span>
	{:else}
		<Icon icon={LoaderCircle} spin />
	{/if}
	<span class="label">{label}</span>
</p>

<style>
p {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	padding: 0 var(--spacing-3) var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}

p :global(svg) {
	flex: none;
	width: var(--spacing-3);
	height: var(--spacing-3);
	color: var(--color-state-running);
}

.waiting {
	color: var(--color-state-attention);
}

.dot {
	flex: none;
	width: var(--spacing-1_5);
	height: var(--spacing-1_5);
	margin: 0 var(--spacing-0_5);
	border-radius: 50%;
	background: var(--color-state-attention);
}

.label {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
