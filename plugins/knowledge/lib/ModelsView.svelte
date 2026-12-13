<script lang="ts">
import { Lock } from "@lucide/svelte";
import { byteSize } from "../format.ts";
import EngineSelect from "./EngineSelect.svelte";
import Group from "./Group.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import ModelRow from "./ModelRow.svelte";
import Page from "./Page.svelte";

// Every model the knowledge base can run, with its size, state, download
// and removal, and what reads and summarises each space
// (docs/spec/16-knowledge-base.md, Knowledge section).
let { knowledge }: { knowledge: Knowledge } = $props();

const onDisk = $derived(
	knowledge.models
		.filter((model) => model.state === "ready")
		.reduce((sum, model) => sum + model.bytes, 0),
);
</script>

<Page
	title="Models"
	description={`${knowledge.readyModels} of ${knowledge.models.length} downloaded · they run on this computer`}
>
	<Group title="Models">
		{#each knowledge.models as model (model.id)}
			<ModelRow {knowledge} {model} />
		{/each}
	</Group>
	<Group title="Spaces">
		<div class="row head" aria-hidden="true">
			<span>Space</span><span>Reads scans</span><span>Summarises</span>
		</div>
		{#each knowledge.spaces as space (space.id)}
			<div class="row">
				<span class="name">
					{space.name}
					{#if space.privacy === "local"}
						<Lock size={12} aria-label="local only" />
					{/if}
				</span>
				<EngineSelect {knowledge} {space} purpose="ocr" />
				<EngineSelect {knowledge} {space} purpose="text" />
			</div>
		{/each}
		<p class="note">
			Your agent uses the model picked in Settings, under Generated text, and
			only reads spaces that allow agents.{onDisk > 0
				? ` Downloaded models take ${byteSize(onDisk)}.`
				: ""}
		</p>
	</Group>
</Page>

<style>
.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) var(--spacing-field) var(
			--spacing-field
		);
	align-items: center;
	gap: var(--spacing-3);
	padding: var(--spacing-2) var(--spacing-3_5);
}
.head {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.name {
	display: flex;
	align-items: center;
	gap: var(--spacing-1_5);
	overflow: hidden;
	color: var(--color-text);
	white-space: nowrap;
}
.note {
	margin: 0;
	padding: var(--spacing-2_5) var(--spacing-3_5);
	color: var(--color-text-soft);
	font-size: var(--text-sm);
}
</style>
