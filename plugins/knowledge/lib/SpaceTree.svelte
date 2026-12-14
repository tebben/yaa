<script lang="ts">
import { Pin, Upload } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { sourceLabel } from "../format.ts";
import DrawerRow from "./DrawerRow.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import { sourceIcon } from "./source-icon.ts";
import { spaceIcon } from "./space-icon.ts";

// A space in the drawer: its row opens all its documents; unfolded, its
// sources, its uploads and its facts, where it has any, each opening the same table narrowed
// to them.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

const open = $derived(knowledge.expanded.has(space.id));
const sources = $derived(knowledge.spaceSources(space.id));
const facts = $derived(knowledge.spaceFacts(space.id).length);
const uploads = $derived(
	space.documents - sources.reduce((sum, source) => sum + source.documents, 0),
);
</script>

<DrawerRow
	icon={spaceIcon(space)}
	label={space.name}
	detail={space.documents.toLocaleString("en")}
	locked={space.privacy === "local"}
	selected={knowledge.isAt("space", space.id, { kind: "all" })}
	expanded={open}
	ontoggle={() => knowledge.toggleExpanded(space.id)}
	onclick={() => {
		if (!open) knowledge.toggleExpanded(space.id);
		knowledge.openSpace(space.id);
	}}
/>
{#if open}
	<div class="kids">
		{#each sources as source (source.id)}
			<DrawerRow
				child
				icon={sourceIcon(source)}
				label={sourceLabel(source)}
				detail={source.documents.toLocaleString("en")}
				failing={source.error !== null}
				selected={knowledge.isAt("space", space.id, {
					kind: "source",
					source: source.id,
				})}
				onclick={() =>
					knowledge.openSpace(space.id, { kind: "source", source: source.id })}
			/>
		{/each}
		{#if uploads > 0}
			<DrawerRow
				child
				icon={Upload}
				label="Uploads"
				detail={uploads.toLocaleString("en")}
				selected={knowledge.isAt("space", space.id, { kind: "uploads" })}
				onclick={() => knowledge.openSpace(space.id, { kind: "uploads" })}
			/>
		{/if}
		{#if facts > 0}
			<DrawerRow
				child
				icon={Pin}
				label="Facts"
				detail={String(facts)}
				selected={knowledge.isAt("space", space.id, { kind: "facts" })}
				onclick={() => knowledge.openSpace(space.id, { kind: "facts" })}
			/>
		{/if}
	</div>
{/if}

<style>
.kids {
	position: relative;
}
.kids::before {
	position: absolute;
	top: 0;
	bottom: var(--spacing-1);
	left: calc(var(--spacing-1) + var(--spacing-4) + var(--spacing-0_5));
	width: 1px;
	background: var(--color-border-strong);
	content: "";
}
</style>
