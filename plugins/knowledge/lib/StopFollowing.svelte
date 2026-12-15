<script lang="ts">
import { Rss } from "@lucide/svelte";
import type { KbSource } from "@yaa/contracts/kb";
import { Button } from "@yaa/ui";
import { count, sourceLabel } from "../format.ts";
import Choices from "./Choices.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";
import Sheet from "./Sheet.svelte";

// Stops following a source. Its documents stay by default, no longer
// updated; or they go with their passages, but those the user retitled.
let {
	knowledge,
	source,
	onclose,
}: { knowledge: Knowledge; source: KbSource; onclose: () => void } = $props();

let keep = $state(true);
const name = $derived(sourceLabel(source));
const stop = () => {
	void knowledge.removeSource(source, keep ? "keep" : "remove");
	onclose();
};
const documents = $derived(count(source.documents, "document", "documents"));
const choices = $derived([
	{ value: "keep", title: `Keep ${documents}`, text: "No longer updated" },
	{ value: "delete", title: `Delete ${documents}` },
]);
</script>

<Sheet
	icon={Rss}
	title={`Stop following ${name.charAt(0).toLowerCase()}${name.slice(1)}`}
	{onclose}
	onsubmit={stop}
>
	<Choices
		label="Its documents"
		options={choices}
		value={keep ? "keep" : "delete"}
		onchange={(value) => {
			keep = value === "keep";
		}}
	/>
	{#snippet actions()}
		<Button variant="ghost" onclick={onclose}>Cancel</Button>
		<Button onclick={stop}>Stop following</Button>
	{/snippet}
</Sheet>
