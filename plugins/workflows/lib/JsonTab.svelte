<script lang="ts">
import { leanDefinition } from "@yaa/contracts/workflow";
import { Button } from "@yaa/ui";
import type { Editor } from "./editor.svelte.ts";

// The workflow as its file holds it, to edit as text: inputs, stages and
// triggers too. Apply puts it in the working copy, which Save writes.
let { editor }: { editor: Editor } = $props();
const shown = $derived(
	editor.working === null
		? ""
		: JSON.stringify(leanDefinition(editor.working), null, "\t"),
);
let text = $state("");
let problem = $state<string | null>(null);
$effect(() => {
	text = shown;
	problem = null;
});
</script>

<section class="json" aria-label="The workflow as JSON">
	<textarea class="text" spellcheck="false" bind:value={text}></textarea>
	<footer class="foot">
		{#if problem}
			<span class="problem">{problem}</span>
		{/if}
		<span class="actions">
			<Button disabled={text === shown} onclick={() => (text = shown)}
				>Revert</Button
			>
			<Button
				variant="primary"
				disabled={text === shown}
				onclick={() => (problem = editor.applyJson(text))}
				>Apply</Button
			>
		</span>
	</footer>
</section>

<style>
.json {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
}
.text {
	flex: 1;
	min-height: 0;
	margin: 0;
	padding: var(--spacing-3) var(--spacing-4);
	border: none;
	background: var(--color-surface);
	color: var(--color-text);
	font-family: var(--font-mono);
	font-size: var(--text-xs);
	tab-size: 2;
	resize: none;
}
.text:focus-visible {
	outline: none;
}
.foot {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--spacing-2);
	height: var(--spacing-footer);
	padding: 0 var(--spacing-3);
	border-top: 1px solid var(--color-border);
}
.problem {
	flex: 1;
	color: var(--color-state-error);
	font-size: var(--text-sm);
}
.actions {
	display: flex;
	gap: var(--spacing-1);
	margin-left: auto;
}
</style>
