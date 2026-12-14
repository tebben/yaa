<script lang="ts">
import { ChevronDown, ChevronUp, TextSearch } from "@lucide/svelte";
import { IconButton } from "@yaa/ui";
import type { Find } from "./find.svelte.ts";

// A line under the viewer's bar while a document opened from search
// results marks the search's words: which match is shown and arrows to
// the others.
let { find }: { find: Find } = $props();
</script>

<div class="strip">
	<span class="icon"><TextSearch size={14} /></span>
	<span>Match {find.index + 1} of {find.total} in this document</span>
	<span class="grow"></span>
	<IconButton
		icon={ChevronUp}
		label="Previous match"
		size="row"
		onclick={() => find.step(-1)}
	/>
	<IconButton
		icon={ChevronDown}
		label="Next match"
		size="row"
		onclick={() => find.step(1)}
	/>
</div>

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
.icon {
	display: flex;
	color: var(--color-accent);
}
.grow {
	flex: 1;
}
</style>
