<script lang="ts">
import { FolderInput, RotateCcw, Tag, Tags, Trash2, X } from "@lucide/svelte";
import { Button, Checkbox, IconButton } from "@yaa/ui";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// What to do with the documents ticked in a space's list: tag or untag
// them, move them, process them again or delete them, which asks once more
// before it does. The box ticks every document the filters keep.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: string } = $props();

const selection = $derived(knowledge.selection);
const ticked = $derived(selection.count(knowledge.total));
</script>

<div class="bar" role="toolbar" aria-label="Selected documents">
	<Checkbox
		checked={selection.everything}
		indeterminate={selection.any && !selection.everything}
		label="Select every document the filters keep"
		onchange={(on) => {
			if (on) selection.all();
			else selection.clear();
		}}
	/>
	<span class="count"
		>{ticked.toLocaleString("en")} selected{selection.everything
			? ", all that match"
			: ""}</span
	>
	<span class="grow"></span>
	<Button onclick={() => keys.pickTag(space, true)}
		><Tag size={14} /> Tag</Button
	>
	<Button onclick={() => keys.pickTag(space, false)}
		><Tags size={14} /> Untag</Button
	>
	<Button onclick={() => keys.pickSpace(space)}
		><FolderInput size={14} /> Move</Button
	>
	<Button onclick={() => void knowledge.retrySelected(space)}
		><RotateCcw size={14} /> Process again</Button
	>
	<span class="danger">
		<Button onclick={() => keys.deleteSelected(space)}
			><Trash2 size={14} />
			{keys.confirmingDelete
				? `Really delete ${ticked.toLocaleString("en")}?`
				: `Delete ${ticked.toLocaleString("en")}`}</Button
		>
	</span>
	<IconButton icon={X} label="Clear the selection" onclick={selection.clear} />
</div>

<style>
.bar {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1_5);
	padding: var(--spacing-1_5) var(--spacing-3_5);
	overflow: hidden;
	border-bottom: 1px solid var(--color-border);
	background: var(--color-selection);
}
.count {
	font-size: var(--text-sm);
	white-space: nowrap;
}
.grow {
	flex: 1;
}
.danger {
	color: var(--color-state-error);
}
.danger :global(button) {
	color: var(--color-state-error);
}
</style>
