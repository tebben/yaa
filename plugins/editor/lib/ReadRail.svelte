<script lang="ts">
import ListTree from "@lucide/svelte/icons/list-tree";
import { keyParts } from "@yaa/commands/key-chord";
import { IconButton, Kbd, Segmented } from "@yaa/ui";
import type { ReadView } from "./read-view.svelte.ts";

// The rail over a file that can be read in place of its text: a choice
// between the two, the key that switches, and what the read view offers.
let {
	read,
	kind,
	keysFor,
}: {
	read: ReadView;
	kind: "markdown" | "svg";
	keysFor: (command: string) => readonly string[];
} = $props();

const views = {
	markdown: { label: "Markdown view", text: "Edit", read: "Read" },
	svg: { label: "SVG view", text: "Code", read: "Image" },
};
const options = $derived([
	{ value: "text", label: views[kind].text },
	{ value: "read", label: views[kind].read },
]);
const chosen = $derived(read.current === undefined ? "text" : "read");

const shortcut = (command: string) => {
	const [key] = keysFor(command);
	return key === undefined ? undefined : keyParts(key);
};
const switches = $derived(shortcut("editor.togglePreview"));
</script>

<div class="rail" role="toolbar" aria-label={views[kind].label}>
	<Segmented
		value={chosen}
		{options}
		label={views[kind].label}
		onchange={(next) => {
			if (next !== chosen) read.toggle();
		}}
	/>
	{#if switches}
		<span class="key"><Kbd keys={switches} /></span>
	{/if}
	{#if read.current === "markdown"}
		<span class="end">
			<IconButton
				icon={ListTree}
				label="Show table of contents"
				shortcut={shortcut("editor.toggleMarkdownToc")}
				tooltipSide="bottom"
				pressed={read.toc}
				onclick={read.toggleToc}
			/>
		</span>
	{/if}
</div>

<style>
.rail {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	padding: var(--spacing-1) var(--spacing-2);
	border-bottom: 1px solid var(--color-border);
	background: var(--color-panel-header);
}

/* The key is a hint, quieter than the choice. */
.key {
	display: flex;
	opacity: 0.7;
}

.end {
	display: flex;
	margin-left: auto;
}
</style>
