<script lang="ts">
import { BrainCircuit } from "@lucide/svelte";
import type { ModelState } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { byteSize } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";

// The embedding model: what it does and costs, how far its download is, and
// the one action its state allows (docs/spec/16-knowledge-base.md, Model
// runtime).
let { knowledge, model }: { knowledge: Knowledge; model: ModelState } =
	$props();

const share = $derived(
	model.bytes === 0 ? 0 : Math.min(100, (model.received / model.bytes) * 100),
);
</script>

<div class="model">
	<span class="icon"><BrainCircuit size={16} /></span>
	<div class="text">
		<div class="head">
			<span class="title">Search by meaning</span>
			<span class="meta"
				>{model.name} · {byteSize(model.bytes)} · runs on this computer</span
			>
		</div>
		{#if model.state === "downloading"}
			<div class="bar" aria-hidden="true">
				<span style:width="{share}%"></span>
			</div>
			<p>Downloading: {byteSize(model.received)} of {byteSize(model.bytes)}</p>
		{:else if model.state === "ready"}
			<p>
				On: search ranks passages by meaning and by keywords. New documents are
				embedded in the background.
			</p>
		{:else if model.state === "failed"}
			<p class="error">{model.error}</p>
		{:else}
			<p>
				Finds passages that say what you mean in other words, in English, Dutch,
				French and more. Nothing you search or add leaves this computer.
			</p>
		{/if}
	</div>
	<span class="action">
		{#if model.state === "absent"}
			<Button
				variant="primary"
				onclick={() => void knowledge.downloadModel(model.id)}
				>Download {byteSize(model.bytes)}</Button
			>
		{:else if model.state === "failed"}
			<Button onclick={() => void knowledge.downloadModel(model.id)}
				>Try again</Button
			>
		{:else if model.state === "downloading"}
			<Button
				variant="ghost"
				onclick={() => void knowledge.removeModel(model.id)}
				>Cancel</Button
			>
		{:else}
			<Button
				variant="ghost"
				onclick={() => void knowledge.removeModel(model.id)}
				>Remove</Button
			>
		{/if}
	</span>
</div>

<style>
.model {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2_5);
	padding: var(--spacing-2_5) var(--spacing-2_5) var(--spacing-2_5)
		var(--spacing-3_5);
	font-size: var(--text-sm);
}
.icon {
	display: flex;
	flex: none;
	margin-top: var(--spacing-0_5);
	color: var(--color-text-muted);
}
.text {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--spacing-1);
	min-width: 0;
}
.head {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: var(--spacing-2);
}
.title {
	color: var(--color-text);
	font-weight: var(--font-weight-medium);
}
.meta {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
p {
	margin: 0;
	color: var(--color-text-soft);
}
.error {
	color: var(--color-state-error);
}
.bar {
	height: var(--spacing-1);
	overflow: hidden;
	border-radius: var(--radius-control);
	background: var(--color-raised);
}
.bar span {
	display: block;
	height: 100%;
	background: var(--color-accent);
}
.action {
	flex: none;
}
</style>
