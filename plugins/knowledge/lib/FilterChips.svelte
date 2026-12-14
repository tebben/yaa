<script lang="ts">
import type { DocumentStatus, KbSource, Space } from "@yaa/contracts/kb";
import { kindName, sourceLabel } from "../format.ts";
import FilterChip from "./FilterChip.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// The table's filter chips: Kind, Tag, Source and Status, each offering the
// values the space has, with how many documents have each. A source's table
// has no Source chip.
let {
	knowledge,
	space,
	source,
}: { knowledge: Knowledge; space: Space; source: KbSource | undefined } =
	$props();

const filters = $derived(knowledge.library.filters);
const picked = $derived(filters.selection);
const facets = $derived(knowledge.facets);
const STATUSES: { value: DocumentStatus; label: string }[] = [
	{ value: "processing", label: "Processing" },
	{ value: "failed", label: "Failed" },
	{ value: "ready", label: "Ready" },
];
</script>

<div class="chips">
	<FilterChip
		label="Kind"
		items={facets.kinds.map(({ value, documents }) => ({
			value,
			label: kindName(value),
			detail: String(documents),
		}))}
		picked={picked.kinds}
		ontoggle={(value) => {
			const kind = facets.kinds.find((one) => one.value === value);
			if (kind !== undefined) filters.toggleKind(kind.value);
		}}
	/>
	<FilterChip
		label="Tag"
		items={facets.tags.map(({ value, documents }) => ({
			value,
			label: value,
			detail: String(documents),
		}))}
		picked={picked.tags}
		ontoggle={(value) => filters.toggleTag(value)}
	/>
	{#if source === undefined}
		<FilterChip
			label="Source"
			items={knowledge.spaceSources(space.id).map((one) => ({
				value: String(one.id),
				label: sourceLabel(one),
				detail: String(one.documents),
			}))}
			picked={picked.sources.map(String)}
			ontoggle={(value) => filters.toggleSource(Number(value))}
		/>
	{/if}
	<FilterChip
		label="Status"
		items={STATUSES}
		picked={picked.statuses}
		ontoggle={(value) => {
			const status = STATUSES.find((one) => one.value === value);
			if (status !== undefined) filters.toggleStatus(status.value);
		}}
	/>
</div>

<style>
.chips {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	height: var(--spacing-panel-header);
	padding: 0 var(--spacing-2_5) 0 var(--spacing-3);
	overflow: hidden;
	border-bottom: 1px solid var(--color-border);
	white-space: nowrap;
}
</style>
