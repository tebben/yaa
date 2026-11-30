<script lang="ts">
import ArrowDown from "@lucide/svelte/icons/arrow-down";
import ArrowUp from "@lucide/svelte/icons/arrow-up";
import Check from "@lucide/svelte/icons/check";
import Columns from "@lucide/svelte/icons/columns-3";
import Sparkles from "@lucide/svelte/icons/sparkles";
import { keyParts } from "@yaa/commands/key-chord";
import { Button, Icon, IconButton } from "@yaa/ui";
import type { Merge } from "./merge.svelte.ts";

// Where the merged text stands, over it: the conflicts left, moving between
// them, and marking the file resolved.
let {
	merge,
	keysFor,
}: { merge: Merge; keysFor: (command: string) => readonly string[] } = $props();

const shortcut = (command: string) => {
	const [key] = keysFor(command);
	return key === undefined ? undefined : keyParts(key);
};
</script>

<div class="toolbar">
	<span class="count">
		{#if merge.count === 0}
			No conflicts left
		{:else}
			Conflict {merge.at + 1} of {merge.count}
		{/if}
	</span>
	<IconButton
		icon={ArrowUp}
		label="Previous conflict"
		shortcut={shortcut("editor.merge.previous")}
		disabled={merge.count === 0}
		onclick={merge.previous}
	/>
	<IconButton
		icon={ArrowDown}
		label="Next conflict"
		shortcut={shortcut("editor.merge.next")}
		disabled={merge.count === 0}
		onclick={merge.next}
	/>
	<IconButton
		icon={Columns}
		label="Show the common ancestor"
		pressed={merge.base}
		onclick={merge.toggleBase}
	/>
	<IconButton
		icon={Sparkles}
		label="Resolve this file with agent"
		disabled={merge.count === 0}
		onclick={merge.askAgent}
	/>
	<Button
		variant="primary"
		disabled={merge.busy || merge.count > 0}
		title="Save the file and mark it resolved"
		onclick={merge.resolve}
	>
		<Icon icon={Check} class="size-3.5" />
		Mark resolved
	</Button>
</div>

<style>
.toolbar {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-1);
	min-height: var(--spacing-panel-header);
	padding: 0 var(--spacing-3);
	border-bottom: 1px solid var(--color-border);
}

.count {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	color: var(--color-text-soft);
	font-size: var(--text-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
