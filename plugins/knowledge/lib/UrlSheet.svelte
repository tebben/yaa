<script lang="ts">
import { Globe } from "@lucide/svelte";
import { Button, TextField } from "@yaa/ui";
import Sheet from "./Sheet.svelte";

// A web page to keep as a document: its address.
let {
	onsave,
	onclose,
}: { onsave: (url: string) => void; onclose: () => void } = $props();

let url = $state("");
const ready = $derived(URL.canParse(url.trim()) && /^https?:/.test(url.trim()));
const save = () => {
	if (!ready) return;
	onsave(url.trim());
	onclose();
};
</script>

<Sheet icon={Globe} title="Add web page" {onclose} onsubmit={save}>
	<TextField
		bind:value={url}
		placeholder="https://"
		aria-label="Address"
		onkeydown={(event) => {
			if (event.key === "Enter") {
				event.preventDefault();
				save();
			}
		}}
	/>
	{#snippet actions()}
		<Button variant="ghost" onclick={onclose}>Cancel</Button>
		<Button variant="primary" disabled={!ready} onclick={save}>Add</Button>
	{/snippet}
</Sheet>
