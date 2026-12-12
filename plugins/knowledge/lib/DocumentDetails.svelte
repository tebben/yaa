<script lang="ts">
import type { DocumentContent } from "@yaa/contracts/kb";
import { Select, TextField } from "@yaa/ui";
import { untrack } from "svelte";
import DocumentOrigin from "./DocumentOrigin.svelte";
import {
	createDocumentFields,
	leaveOnEnter,
} from "./document-fields.svelte.ts";
import Field from "./Field.svelte";
import type { Knowledge } from "./knowledge.svelte.ts";

// A document's details, edited in place: each field saves when it loses
// focus. Then where it came from and its processing history.
let { knowledge, content }: { knowledge: Knowledge; content: DocumentContent } =
	$props();

const document = $derived(content.document);
const { fields, saveTitle, saveDate, saveTags } = untrack(() =>
	createDocumentFields(knowledge, content.document),
);
</script>

<aside class="details" aria-label="Details">
	<Field label="Title"
		><TextField
			bind:value={fields.title}
			aria-label="Title"
			onblur={saveTitle}
			onkeydown={leaveOnEnter}
		/></Field
	>
	<Field label="Document date"
		><TextField
			bind:value={fields.date}
			aria-label="Document date"
			placeholder="yyyy-mm-dd"
			onblur={saveDate}
			onkeydown={leaveOnEnter}
		/></Field
	>
	<Field label="Tags"
		><TextField
			bind:value={fields.tags}
			aria-label="Tags"
			onblur={saveTags}
			onkeydown={leaveOnEnter}
		/></Field
	>
	<Field label="Space"
		><Select
			value={document.space}
			options={knowledge.spaceOptions}
			label="Space"
			onchange={(space) =>
				void knowledge.updateDocument({ id: document.id, space })}
		/></Field
	>
	<DocumentOrigin {content} />
</aside>

<style>
.details {
	position: sticky;
	top: 0;
	display: flex;
	flex-direction: column;
	gap: var(--spacing-3);
	padding: var(--spacing-3_5);
	border: 1px solid var(--color-border);
	border-radius: var(--radius-control);
	background: var(--color-menu);
}
</style>
