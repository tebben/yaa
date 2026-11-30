<script lang="ts">
import LoaderCircle from "@lucide/svelte/icons/loader-circle";
import { Icon } from "@yaa/ui";

// What the agent is doing, so that a wait never looks like nothing running.
let { label }: { label: string } = $props();
</script>

<p role="status" title={label}>
	<Icon icon={LoaderCircle} />
	<span>{label}</span>
</p>

<style>
p {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	padding: 0 var(--spacing-3) var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-2xs);
}

p :global(svg) {
	flex: none;
	width: var(--spacing-3);
	height: var(--spacing-3);
	color: var(--color-state-running);
	animation: spin 1.2s linear infinite;
}

span {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}

@media (prefers-reduced-motion: reduce) {
	p :global(svg) {
		animation: none;
	}
}
</style>
