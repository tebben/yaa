<script lang="ts">
import { CircleCheck, CircleX, Clock } from "@lucide/svelte";
import type { Batch } from "@yaa/contracts/kb";

// What a sync did with a file after ingest: moved or trashed it, left it
// because it changed since it was read, or failed to, and why.
let { file }: { file: Batch["settled"][number] } = $props();
</script>

<div class="settled">
	<span class={["state", file.outcome]}>
		{#if file.outcome === "failed"}
			<CircleX size={14} />
		{:else if file.outcome === "changed"}
			<Clock size={14} />
		{:else}
			<CircleCheck size={14} />
		{/if}
	</span>
	<span class="name">{file.name}</span>
	<span class="text" title={file.text}>{file.text}</span>
</div>

<style>
.settled {
	display: grid;
	grid-template-columns: var(--spacing-4) minmax(0, 1fr) minmax(0, 3fr);
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-1) var(--spacing-3);
	font-size: var(--text-sm);
}
.state {
	display: flex;
	justify-content: center;
	color: var(--color-text-muted);
}
.state.moved,
.state.trashed {
	color: var(--color-state-done);
}
.state.failed {
	color: var(--color-state-error);
}
.name {
	overflow: hidden;
	color: var(--color-text);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.text {
	overflow: hidden;
	color: var(--color-text-soft);
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
