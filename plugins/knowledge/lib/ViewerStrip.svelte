<script lang="ts">
import { CircleAlert, LoaderCircle } from "@lucide/svelte";
import type { KbDocument } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { stageWord } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// A line under the viewer's bar while the document is not fully read: why
// it failed, with the fix, or how far its processing is.
let { knowledge, document }: { knowledge: Knowledge; document: KbDocument } =
	$props();

const job = $derived(
	knowledge.activity.jobs.find((one) => one.document === document.id),
);
</script>

{#if document.status === "failed"}
	<div class="strip failed">
		<span class="icon"><CircleAlert size={12} /></span>
		<span>Failed: {document.error ?? "unknown error"}</span>
		<span class="grow"></span>
		{#if document.waitingOcr > 0}
			<Button
				size="small"
				onclick={() => knowledge.openSettings(document.space)}
				>Set OCR model</Button
			>
		{:else}
			<Button
				size="small"
				onclick={() => void knowledge.retryDocument(document.id)}
				>Process again</Button
			>
		{/if}
	</div>
{:else if document.status === "processing"}
	<div class="strip">
		<span class="icon running"
			><LoaderCircle size={12} class="yaa-spin" /></span
		>
		<span
			>Processing{job === undefined
				? ""
				: ` · ${stageWord(job.stage)}`}{job?.progress
				? ` · page ${job.progress.done} of ${job.progress.total}`
				: ""}</span
		>
		<span class="grow"></span>
		<span class="muted">Not in search yet</span>
	</div>
{/if}

<style>
.strip {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	height: calc(var(--spacing-control) + var(--spacing-2));
	padding: 0 var(--spacing-2) 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-menu);
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
.failed {
	background: color-mix(in srgb, var(--color-state-error) 8%, transparent);
}
.icon {
	display: flex;
	color: var(--color-state-error);
}
.running {
	color: var(--color-state-running);
}
.grow {
	flex: 1;
}
.muted {
	color: var(--color-text-muted);
}
</style>
