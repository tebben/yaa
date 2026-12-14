<script lang="ts">
import { FolderInput, RotateCcw, Tag, Trash2 } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { kindName, sourceLabel } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// What the ticked documents can have done to them, beside the table: tag
// them, move them, process them again, or delete them on a second press,
// which a sync does not undo and Undo does for a while.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: Space } = $props();

const library = $derived(knowledge.library);
const ticked = $derived(library.selection.count(library.total));
const view = $derived(library.view);
const narrowed = $derived.by(() => {
	const { kinds, tags, statuses } = library.filters.selection;
	const source =
		view.kind === "source" ? knowledge.sourceOf(view.source) : undefined;
	return [
		...(statuses.length > 0 ? [`Status: ${statuses.join(", ")}`] : []),
		...(kinds.length > 0 ? [`Kind: ${kinds.map(kindName).join(", ")}`] : []),
		...(tags.length > 0 ? [`Tag: ${tags.join(", ")}`] : []),
		...(source !== undefined ? [sourceLabel(source)] : []),
		...(view.kind === "uploads" ? ["Uploads"] : []),
	].join(" · ");
});
</script>

<div class="pane">
	<h2>{ticked.toLocaleString("en")} selected</h2>
	<p class="narrowed">{narrowed === "" ? space.name : narrowed}</p>
	<div class="actions">
		<button type="button" class="action" onclick={() => keys.pickTag(space.id)}>
			<Tag size={16} /><span class="title">Tag…</span>
		</button>
		<button
			type="button"
			class="action"
			onclick={() => keys.pickSpace(space.id)}
		>
			<FolderInput size={16} /><span class="title">Move to space…</span>
		</button>
		<button
			type="button"
			class="action"
			onclick={() => void knowledge.retryTicked(space.id)}
		>
			<RotateCcw size={16} /><span class="title">Process again</span>
		</button>
		<button
			type="button"
			class={["action danger", { armed: keys.confirmingDelete }]}
			onclick={keys.deleteTicked}
		>
			<Trash2 size={16} />
			<span class="text">
				<span class="title"
					>{keys.confirmingDelete
						? `Press again to delete ${ticked}`
						: "Delete"}</span
				>
				<span class="note">Not re-added on sync · Undo for 10 s</span>
			</span>
		</button>
	</div>
</div>

<style>
.pane {
	height: 100%;
	overflow: auto;
	padding: var(--spacing-4) var(--spacing-4_5);
}
h2 {
	margin: calc(var(--spacing-4) * 2.5) 0 0;
	font-size: var(--text-lg);
	font-weight: var(--font-weight-semibold);
	text-align: center;
}
.narrowed {
	margin: 0 0 var(--spacing-4_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
	text-align: center;
}
.actions {
	display: grid;
	grid-template-columns: repeat(2, 1fr);
	gap: var(--spacing-2);
	max-width: var(--spacing-space-home);
	margin: 0 auto;
}
.action {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-2_5);
	padding: var(--spacing-2_5) var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-overlay);
	background: var(--color-menu);
	color: var(--color-text);
	font: inherit;
	text-align: left;
	cursor: pointer;
}
.action:hover {
	background: var(--color-hover);
}
.text {
	display: flex;
	flex-direction: column;
}
.title {
	font-weight: var(--font-weight-medium);
}
.note {
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.danger {
	color: var(--color-state-error);
}
.armed {
	border-color: var(--color-state-error);
	background: color-mix(in srgb, var(--color-state-error) 8%, transparent);
}
</style>
