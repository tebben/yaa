<script lang="ts">
import Eye from "@lucide/svelte/icons/eye";
import ListTree from "@lucide/svelte/icons/list-tree";
import Pencil from "@lucide/svelte/icons/pencil";
import { keyParts } from "@yaa/commands/key-chord";
import { IconButton, Ribbon } from "@yaa/ui";
import type { ReadView } from "./read-view.svelte.ts";

// Switches a file between its text and what shows in its place.
let {
	read,
	kind,
	keysFor,
}: {
	read: ReadView;
	kind: "markdown" | "svg";
	keysFor: (command: string) => readonly string[];
} = $props();

const labels = {
	markdown: { name: "Markdown", edit: "Edit Markdown", view: "Read Markdown" },
	svg: { name: "SVG", edit: "Edit SVG", view: "Show the image" },
};

const shortcut = (command: string) => {
	const [key] = keysFor(command);
	return key === undefined ? undefined : keyParts(key);
};
</script>

<Ribbon label={labels[kind].name}>
	<IconButton
		icon={Pencil}
		label={labels[kind].edit}
		shortcut={shortcut("editor.togglePreview")}
		pressed={!read.current}
		onclick={() => {
			if (read.current) read.toggle();
		}}
	/>
	<IconButton
		icon={Eye}
		label={labels[kind].view}
		shortcut={shortcut("editor.togglePreview")}
		pressed={read.current !== undefined}
		onclick={() => {
			if (!read.current) read.toggle();
		}}
	/>
	{#if read.current === "markdown"}
		<IconButton
			icon={ListTree}
			label="Show table of contents"
			shortcut={shortcut("editor.toggleMarkdownToc")}
			pressed={read.toc}
			onclick={read.toggleToc}
		/>
	{/if}
</Ribbon>
