<script lang="ts">
import CaseSensitive from "@lucide/svelte/icons/case-sensitive";
import FileX from "@lucide/svelte/icons/file-x";
import Ghost from "@lucide/svelte/icons/ghost";
import Regex from "@lucide/svelte/icons/regex";
import WholeWord from "@lucide/svelte/icons/whole-word";
import { keyParts } from "@yaa/commands/key-chord";
import type { OverlayContext } from "@yaa/plugin-api/ui";
import { IconButton } from "@yaa/ui";
import type { SearchController } from "./search.svelte.ts";

let {
	search,
	keysFor,
}: {
	search: SearchController;
	keysFor: OverlayContext["commands"]["keysFor"];
} = $props();

const toggles = [
	{ name: "matchCase", icon: CaseSensitive, label: "Match case" },
	{ name: "wholeWord", icon: WholeWord, label: "Whole word" },
	{ name: "regex", icon: Regex, label: "Regular expression" },
	{ name: "hidden", icon: Ghost, label: "Hidden files" },
	{ name: "ignored", icon: FileX, label: "Ignored files" },
] as const;

const shortcut = (name: string) => {
	const [key] = keysFor(`editor.search.${name}`);
	return key === undefined ? undefined : keyParts(key);
};
</script>

{#each toggles as { name, icon, label } (name)}
	<IconButton
		{icon}
		{label}
		shortcut={shortcut(name)}
		pressed={search.toggles[name]}
		tooltipSide="bottom"
		onclick={() => search.toggle(name)}
	/>
{/each}
