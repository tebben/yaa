<script lang="ts">
import { Trash2 } from "@lucide/svelte";
import type { Space } from "@yaa/contracts/kb";
import { Button, TextField } from "@yaa/ui";
import { count } from "../format.ts";
import HomeGroup from "./HomeGroup.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import SettingRow from "./SettingRow.svelte";
import Sheet from "./Sheet.svelte";

// Deleting a space of the user's, once its name is typed. yaa keeps the
// others: a project's space goes with its project.
let { knowledge, space }: { knowledge: Knowledge; space: Space } = $props();

let deleting = $state(false);
let typed = $state("");
const remove = () => {
	if (typed.trim() !== space.name) return;
	deleting = false;
	void knowledge.deleteSpace(space.id);
};
</script>

{#if space.kind === "user"}
	<HomeGroup title="Delete">
		<SettingRow
			title="Delete space"
			note={`${count(space.documents, "document", "documents")}. Files on disk are kept.`}
		>
			{#snippet end()}
				<span class="danger">
					<Button
						size="small"
						onclick={() => {
							deleting = true;
							typed = "";
						}}
						>Delete…</Button
					>
				</span>
			{/snippet}
		</SettingRow>
	</HomeGroup>
{/if}
{#if deleting}
	<Sheet
		icon={Trash2}
		title={`Delete ${space.name}`}
		onclose={() => (deleting = false)}
		onsubmit={remove}
	>
		<label class="confirm">
			<span>Type <strong>{space.name}</strong> to delete it</span>
			<TextField bind:value={typed} aria-label="The space's name" />
		</label>
		{#snippet actions()}
			<Button variant="ghost" onclick={() => (deleting = false)}>Cancel</Button>
			<Button
				variant="primary"
				disabled={typed.trim() !== space.name}
				onclick={remove}
				>Delete {space.name}</Button
			>
		{/snippet}
	</Sheet>
{/if}

<style>
.danger {
	display: contents;
	color: var(--color-state-error);
}
.danger :global(button) {
	color: var(--color-state-error);
}
.confirm {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1_5);
	font-size: var(--text-sm);
}
</style>
