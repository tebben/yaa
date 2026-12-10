<script lang="ts">
import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
import { Button, Icon, Markdown, Segmented } from "@yaa/ui";
import { tick } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { NewIssueController } from "./new-issue.svelte.ts";

// The issue's text: one field at first, where a line is a whole issue, and
// after Enter a title over a markdown body with Write and Preview.
let { form }: { form: NewIssueController } = $props();

let bodyField: HTMLTextAreaElement | undefined;
const focused: Attachment<HTMLElement> = (element) => {
	element.focus();
};
const bodyAt: Attachment<HTMLTextAreaElement> = (element) => {
	bodyField = element;
	return () => {
		bodyField = undefined;
	};
};
const modes = [
	{ value: "write", label: "Write" },
	{ value: "preview", label: "Preview" },
];
const toBody = async () => {
	form.splitAtEnd();
	await tick();
	bodyField?.focus();
};
</script>

{#if !form.split}
	<textarea
		rows="3"
		class="w-full resize-none bg-transparent px-3 py-3 text-base text-text outline-none placeholder:text-text-muted"
		placeholder="What is the issue? One line is enough."
		aria-label="Issue"
		bind:value={() => form.title, (text) => (form.title = text)}
		onkeydown={(event) => {
			if (event.key !== "Enter" || event.shiftKey || event.ctrlKey) return;
			event.preventDefault();
			void toBody();
		}}
		{@attach focused}
	></textarea>
{:else}
	<div class="flex flex-col gap-2 px-3 py-3">
		<input
			class="rounded-control border border-border bg-raised px-2.5 py-1.5 text-base font-medium text-text outline-none focus:border-border-strong"
			aria-label="Title"
			bind:value={() => form.title, (text) => (form.title = text)}
		>
		<div class="flex items-center gap-2 text-sm text-text-muted">
			<Segmented
				label="Body"
				value={form.preview ? "preview" : "write"}
				options={modes}
				onchange={(mode) => (form.preview = mode === "preview")}
			/>
			{#if form.draftedBy}
				<span class="truncate">Drafted by {form.draftedBy} from your note</span>
			{/if}
			{#if form.note !== null}
				<span class="ml-auto">
					<Button variant="ghost" onclick={form.backToNote}
						><Icon icon={RotateCcw} class="size-3.5" />Back to my note</Button
					>
				</span>
			{/if}
		</div>
		{#if form.preview}
			<div class="rounded-control border border-border px-3 py-2">
				<Markdown text={form.body} />
			</div>
		{:else}
			<textarea
				{@attach bodyAt}
				rows="8"
				class="w-full resize-y rounded-control border border-border bg-raised px-3 py-2 font-mono text-sm text-text outline-none focus:border-border-strong"
				aria-label="Body"
				placeholder="Markdown"
				bind:value={() => form.body, (text) => (form.body = text)}
			></textarea>
		{/if}
	</div>
{/if}
