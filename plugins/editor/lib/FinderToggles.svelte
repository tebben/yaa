<script lang="ts" generics="Name extends keyof SearchToggles">
import CaseSensitive from "@lucide/svelte/icons/case-sensitive";
import FileX from "@lucide/svelte/icons/file-x";
import Ghost from "@lucide/svelte/icons/ghost";
import Regex from "@lucide/svelte/icons/regex";
import WholeWord from "@lucide/svelte/icons/whole-word";
import { keyParts } from "@yaa/commands/key-chord";
import type { OverlayContext } from "@yaa/plugin-api/ui";
import { IconButton } from "@yaa/ui";
import type { SearchToggles } from "./stored.ts";

// A finder's toggles, as icon buttons. Each has the command
// `<command>.<name>`.
let {
	names,
	pressed,
	command,
	keysFor,
	ontoggle,
}: {
	names: readonly Name[];
	pressed: Readonly<Record<Name, boolean>>;
	command: string;
	keysFor: OverlayContext["commands"]["keysFor"];
	ontoggle: (name: Name) => void;
} = $props();

const toggles = {
	matchCase: { icon: CaseSensitive, label: "Match case" },
	wholeWord: { icon: WholeWord, label: "Whole word" },
	regex: { icon: Regex, label: "Regular expression" },
	hidden: { icon: Ghost, label: "Hidden files" },
	ignored: { icon: FileX, label: "Ignored files" },
} as const;

const shortcut = (name: Name) => {
	const [key] = keysFor(`${command}.${name}`);
	return key === undefined ? undefined : keyParts(key);
};
</script>

{#each names as name (name)}
	<IconButton
		icon={toggles[name].icon}
		label={toggles[name].label}
		shortcut={shortcut(name)}
		pressed={pressed[name]}
		tooltipSide="bottom"
		onclick={() => ontoggle(name)}
	/>
{/each}
