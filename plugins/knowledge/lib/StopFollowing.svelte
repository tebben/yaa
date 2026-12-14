<script lang="ts">
import { Unlink } from "@lucide/svelte";
import type { KbSource } from "@yaa/contracts/kb";
import { Button, Kbd } from "@yaa/ui";
import { count, homePath } from "../format.ts";
import type { Knowledge } from "./knowledge.svelte.ts";
import Sheet from "./Sheet.svelte";

// Stops following a source. Its documents stay by default, as added by
// hand; or they go, but those the user renamed.
let {
	knowledge,
	source,
	onclose,
}: { knowledge: Knowledge; source: KbSource; onclose: () => void } = $props();

let keep = $state(true);
const name = $derived(
	source.kind === "folder" ? homePath(source.ref) : source.name,
);
const stop = () => {
	onclose();
	void knowledge.removeSource(source.id, keep ? "keep" : "remove");
};
const choices = $derived([
	{
		keep: true,
		title: `Keep its ${count(source.documents, "document", "documents")}`,
		text: "They stay in the space as if you had added them by hand, and are no longer updated.",
	},
	{
		keep: false,
		title: `Remove its ${count(source.documents, "document", "documents")}`,
		text: "They go from the space and from search. Those you renamed stay.",
	},
]);
</script>

<Sheet
	icon={Unlink}
	title={`Stop following ${name}`}
	description="Nothing new comes in from it after this."
	{onclose}
	onsubmit={stop}
>
	<fieldset class="choices" aria-label="Its documents">
		{#each choices as choice (choice.keep)}
			<button
				type="button"
				aria-pressed={keep === choice.keep}
				class="choice"
				class:chosen={keep === choice.keep}
				onclick={() => {
					keep = choice.keep;
				}}
			>
				<span class="dot" aria-hidden="true"></span>
				<span class="text">
					<span class="title">{choice.title}</span>
					<span class="detail">{choice.text}</span>
				</span>
			</button>
		{/each}
	</fieldset>
	{#snippet actions()}
		<Button variant="ghost" onclick={onclose}>Cancel</Button>
		<Button variant="primary" onclick={stop}>Stop following</Button>
		<Kbd keys={["Ctrl", "Enter"]} />
	{/snippet}
</Sheet>

<style>
.choices {
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
	display: flex;
	flex-direction: column;
	gap: var(--spacing-2);
}
.choice {
	display: flex;
	align-items: flex-start;
	gap: var(--spacing-3);
	padding: var(--spacing-3);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
	text-align: left;
}
.choice:hover {
	background: var(--color-hover);
}
.choice.chosen {
	border-color: var(--color-accent);
}
.dot {
	flex: none;
	width: var(--spacing-3_5);
	height: var(--spacing-3_5);
	margin-top: var(--spacing-0_5);
	border: 1px solid var(--color-border-strong);
	border-radius: 50%;
}
.chosen .dot {
	border: 4px solid var(--color-accent);
}
.text {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
}
.title {
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.detail {
	color: var(--color-text-soft);
	font-size: var(--text-xs);
}
</style>
