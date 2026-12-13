<script lang="ts">
import { Hand } from "@lucide/svelte";
import type { AskView, WorkflowRun } from "@yaa/contracts/workflow-run";
import type { ViewWorkflows } from "@yaa/plugin-api/ui";
import { Button, Markdown, TextArea } from "@yaa/ui";
import { untrack } from "svelte";
import AskField from "./AskField.svelte";
import AskShown from "./AskShown.svelte";
import { createAskForm } from "./ask-form.svelte.ts";

// An Ask on `raised` with a strong line: its title and text, what it shows,
// its fields, then Approve and Reject, which opens the note field in place,
// or Submit.
let {
	ask,
	run,
	view,
	onopen,
	send,
}: {
	ask: AskView;
	run: WorkflowRun;
	view: ViewWorkflows["view"];
	onopen: (() => void) | undefined;
	send: Parameters<typeof createAskForm>[1];
} = $props();
const form = createAskForm(
	untrack(() => ask),
	untrack(() => send),
);
</script>

<form
	class="ask"
	onsubmit={(event) => {
		event.preventDefault();
		if (ask.approve) form.approve();
		else form.submit();
	}}
>
	<h2 class="title"><Hand size={14} /> {ask.title}</h2>
	{#if ask.body !== ""}
		<div class="body yaa-prose"><Markdown text={ask.body} /></div>
	{/if}
	<AskShown {run} {view} {onopen} />
	{#each ask.fields as field (field.id)}
		<AskField
			{field}
			bind:value={
				() => form.values[field.id] ?? "",
				(next) => (form.values[field.id] = next)
			}
		/>
	{/each}
	{#if form.rejecting}
		<div class="note">
			<span>What should change? Without a note the run is cancelled.</span>
			<TextArea bind:value={form.note} aria-label="Note for the agent" />
		</div>
		<div class="buttons">
			<Button variant="primary" disabled={form.busy} onclick={form.reject}
				>Reject</Button
			>
			<Button variant="ghost" onclick={form.cancelReject}>Back</Button>
		</div>
	{:else}
		<div class="buttons">
			<Button type="submit" variant="primary" disabled={form.busy}
				>{ask.approve ? "Approve" : "Submit"}</Button
			>
			{#if ask.approve}
				<Button onclick={form.startReject}>Reject</Button>
			{/if}
		</div>
	{/if}
</form>

<style>
.ask {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding: var(--spacing-3);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-panel);
	background: var(--color-raised);
}
.title {
	display: flex;
	align-items: center;
	gap: var(--spacing-2);
	margin: 0;
	color: var(--color-text);
	font-size: var(--text-sm);
	font-weight: var(--font-weight-medium);
}
.title :global(svg) {
	color: var(--color-state-attention);
}
.body {
	max-height: 16rem;
	overflow-y: auto;
	font-size: var(--text-sm);
}
.note {
	display: flex;
	flex-direction: column;
	gap: var(--spacing-1);
	color: var(--color-text-muted);
	font-size: var(--text-xs);
}
.buttons {
	display: flex;
	gap: var(--spacing-2);
}
</style>
