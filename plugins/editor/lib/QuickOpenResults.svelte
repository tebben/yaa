<script lang="ts">
import { FilePath } from "@yaa/ui";
import FinderList from "./FinderList.svelte";
import FinderNote from "./FinderNote.svelte";
import FinderRow from "./FinderRow.svelte";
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
			<FinderRow
				path={match.item}
				title={match.item}
				selected={index === files.selected}
				onselect={() => files.select(index)}
				onopen={() => files.open(index)}
			>
				<FilePath path={match.item} positions={match.positions} />
			</FinderRow>
		{/snippet}
	</FinderList>
{:else if !files.problem}
	<FinderNote
		>{files.listing ? "Listing files…" : "No matching files"}</FinderNote
	>
{/if}
