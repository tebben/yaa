<script lang="ts">
import { CircleX, LoaderCircle, RotateCcw } from "@lucide/svelte";
import type { Job } from "@yaa/contracts/kb";
import { IconButton } from "@yaa/ui";
import { stageName } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A document being processed, or one that failed with why and a retry.
let {
	knowledge,
	entry,
	failed,
}: { knowledge: Knowledge; entry: Job; failed: boolean } = $props();
</script>

<div class="job">
	{#if failed}
		<span class="failed"><CircleX size={14} /></span>
	{:else}
		<span class="running"><LoaderCircle size={14} /></span>
	{/if}
	<button
		type="button"
		class="title"
		onclick={() => knowledge.openDocument(entry.document)}
	>
		{entry.title}
	</button>
	<span class="stage">{stageName(entry.stage)}</span>
	{#if failed}
		<span class="error" title={entry.error}>{entry.error}</span>
		<IconButton
			icon={RotateCcw}
			label="Run again"
			size="row"
			onclick={() => void knowledge.retryDocument(entry.document)}
		/>
	{/if}
</div>

<style>
.job {
	display: flex;
	align-items: center;
	gap: var(--spacing-2_5);
	min-height: var(--spacing-row);
	padding: var(--spacing-1_5) var(--spacing-2) var(--spacing-1_5)
		var(--spacing-3_5);
	font-size: var(--text-sm);
}
.failed,
.running {
	display: flex;
	flex: none;
	color: var(--color-state-error);
}
.running {
	color: var(--color-state-running);
}
.title {
	color: var(--color-text);
	text-align: left;
}
.title:hover {
	text-decoration: underline;
}
.stage {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.error {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-xs);
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
