<script lang="ts">
import type { Space } from "@yaa/contracts/kb";
import { startFilter } from "../format.ts";
import AddFolderSheet from "./AddFolderSheet.svelte";
import FollowSheet from "./FollowSheet.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import PasteSheet from "./PasteSheet.svelte";
import type { SectionKeys } from "./section-keys.svelte.ts";
import UrlSheet from "./UrlSheet.svelte";

// The sheet open over a space, which adds to it.
let {
	knowledge,
	keys,
	space,
}: { knowledge: Knowledge; keys: SectionKeys; space: Space } = $props();

const close = () => {
	keys.sheet = undefined;
};
</script>

{#if keys.sheet?.kind === "folder"}
	<AddFolderSheet
		{knowledge}
		{keys}
		space={space.id}
		of={keys.sheet.of}
		onclose={close}
	/>
{:else if keys.sheet?.kind === "follow"}
	{@const option = keys.sheet.option}
	<FollowSheet
		{knowledge}
		space={space.id}
		{option}
		filter={startFilter(option.kind)}
		onsave={(filter) =>
			void knowledge.follow(space.id, option, "watch", filter)}
		onclose={close}
	/>
{:else if keys.sheet?.kind === "paste"}
	<PasteSheet
		text={keys.sheet.text}
		onsave={(title, text) => void knowledge.pasteText(space.id, title, text)}
		onclose={close}
	/>
{:else if keys.sheet?.kind === "url"}
	<UrlSheet
		onsave={(url) => void knowledge.addUrl(space.id, url)}
		onclose={close}
	/>
{/if}
