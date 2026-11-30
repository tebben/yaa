<script lang="ts">
import type { OverlayProps } from "@yaa/plugin-api/ui";
import { untrack } from "svelte";
import Finder from "./Finder.svelte";
import FinderToggles from "./FinderToggles.svelte";
import { createFilePreview } from "./file-preview.svelte.ts";
import QuickOpenResults from "./QuickOpenResults.svelte";
import { createQuickOpen } from "./quick-open.svelte.ts";

let { overlay }: OverlayProps = $props();
// An overlay keeps its context for as long as it is open.
const context = untrack(() => overlay);
const files = createQuickOpen(context);
const preview = createFilePreview(context, {
	command: "editor.quickOpen",
	shown: () =>
		files.path === undefined
			? undefined
			: { path: files.path, version: files.path, marks: [] },
});
</script>

<Finder
	title="Go to file"
	label="Go to file"
	text={files.text}
	ontext={(text) => (files.text = text)}
	field={files.setField}
	counter={files.listing ? undefined : String(files.matches.length)}
	{preview}
>
	{#snippet actions()}
		<FinderToggles
			names={["hidden", "ignored"]}
			pressed={files.toggles}
			command="editor.quickOpen"
			keysFor={context.commands.keysFor}
			ontoggle={files.toggle}
		/>
	{/snippet}
	<QuickOpenResults {files} />
</Finder>
