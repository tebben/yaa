<script lang="ts">
import { ClipboardPaste } from "@lucide/svelte";
import { Button, TextArea, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import Sheet from "./Sheet.svelte";

// Text to keep as a document of its own, such as notes from a call.
let {
	text: pasted,
	onsave,
	onclose,
}: {
	text: string;
	onsave: (title: string, text: string) => void;
	onclose: () => void;
} = $props();

let title = $state("");
let text = $state(untrack(() => pasted));
const ready = $derived(title.trim() !== "" && text.trim() !== "");
const save = () => {
	if (!ready) return;
	onsave(title.trim(), text);
	onclose();
};
</script>

<Sheet icon={ClipboardPaste} title="Paste text" {onclose} onsubmit={save}>
	<TextField bind:value={title} placeholder="Title" aria-label="Title" />
	<TextArea
		bind:value={text}
		placeholder="Text or Markdown"
		aria-label="Text"
	/>
	{#snippet actions()}
		<Button variant="ghost" onclick={onclose}>Cancel</Button>
		<Button variant="primary" disabled={!ready} onclick={save}>Add</Button>
	{/snippet}
</Sheet>
