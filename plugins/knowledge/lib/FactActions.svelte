<script lang="ts">
import { Trash } from "@lucide/svelte";
import type { Fact } from "@yaa/contracts/kb";
import { Button, IconButton, Kbd } from "@yaa/ui";
import type { Knowledge } from "./knowledge.svelte.ts";
import type { SectionKeys } from "./section-keys.svelte.ts";

// The fact editor's buttons: save (the form submits), cancel, and delete at
// the far end for a fact that exists.
let {
	knowledge,
	keys,
	fact,
}: { knowledge: Knowledge; keys: SectionKeys; fact: Fact | undefined } =
	$props();
</script>

<div class="buttons">
	<Button type="submit" variant="primary"
		>{fact === undefined ? "Add fact" : "Save"}</Button
	>
	<Button onclick={() => knowledge.edit(undefined)}>Cancel</Button>
	<span class="hint"><Kbd keys={["Ctrl", "Enter"]} /> saves</span>
	{#if fact !== undefined}
		<span class="delete">
			<IconButton
				icon={Trash}
				label="Delete the fact"
				shortcut={keys.keys("knowledge.delete")}
				onclick={() => {
					void knowledge.deleteFact(fact.id);
					knowledge.edit(undefined);
				}}
			/>
		</span>
	{/if}
</div>

<style>
.buttons {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
}
.hint {
	display: inline-flex;
	align-items: center;
	gap: var(--spacing-1_5);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.delete {
	margin-left: auto;
}
</style>
