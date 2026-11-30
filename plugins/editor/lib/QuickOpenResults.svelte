<script lang="ts">
import FinderList from "./FinderList.svelte";
import FinderNote from "./FinderNote.svelte";
import QuickOpenRow from "./QuickOpenRow.svelte";
import type { QuickOpenController } from "./quick-open.svelte.ts";

// The matching files, or why there are none.
let { files }: { files: QuickOpenController } = $props();
</script>

{#if files.problem}
	<FinderNote problem>{files.problem}</FinderNote>
{/if}
{#if files.truncated}
	<FinderNote
		>Too many ignored files: those deepest down are left out.</FinderNote
	>
{/if}
{#if files.matches.length > 0}
	<FinderList
		label="Files"
		items={files.matches}
		selected={files.selected}
		key={(match) => match.item}
	>
		{#snippet row(match, index)}
			<QuickOpenRow
				path={match.item}
				positions={match.positions}
				selected={index === files.selected}
				onselect={() => files.select(index)}
				onopen={() => files.open(index)}
			/>
		{/snippet}
	</FinderList>
{:else if !files.problem}
	<FinderNote
		>{files.listing ? "Listing files…" : "No matching files"}</FinderNote
	>
{/if}
