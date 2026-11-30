<script lang="ts">
import type { OverlayProps } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import Finder from "./Finder.svelte";
import FinderToggles from "./FinderToggles.svelte";
import { createFilePreview } from "./file-preview.svelte.ts";
import SearchResults from "./SearchResults.svelte";
import { createSearch } from "./search.svelte.ts";

let { overlay }: OverlayProps = $props();
// An overlay keeps its context for as long as it is open.
const context = untrack(() => overlay);
const search = createSearch(context);
const preview = createFilePreview(context, {
	command: "editor.search",
	shown: () => search.previewed,
});

const counter = $derived.by(() => {
	const { results } = search;
	if (results?.kind !== "matches") return undefined;
	return results.truncated
		? `${results.matches.length}+`
		: String(results.matches.length);
});
</script>

<Finder
	title="Search"
	label="Search in files"
	text={search.text}
	ontext={(text) => (search.text = text)}
	field={search.setField}
	{counter}
	{preview}
>
	{#snippet actions()}
		<FinderToggles
			names={["matchCase", "wholeWord", "regex", "hidden", "ignored"]}
			pressed={search.toggles}
			command="editor.search"
			keysFor={context.commands.keysFor}
			ontoggle={search.toggle}
		/>
	{/snippet}
	<SearchResults {search} />
</Finder>
