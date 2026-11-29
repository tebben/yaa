<script lang="ts">
import type { HTMLTextareaAttributes } from "svelte/elements";

// A text box of several lines that grows with its text, from two lines up to
// eight. Other attributes, attachments included, go to the textarea.
let {
	value = $bindable(""),
	...textarea
}: Omit<HTMLTextareaAttributes, "class" | "children" | "rows"> = $props();
</script>

<textarea rows="2" {...textarea} bind:value></textarea>

<style>
textarea {
	display: block;
	field-sizing: content;
	width: 100%;
	min-height: calc(2lh + var(--spacing-3) + 2px);
	max-height: calc(8lh + var(--spacing-3) + 2px);
	padding: var(--spacing-1_5) var(--spacing-2);
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text);
	font-size: var(--text-sm);
	line-height: var(--leading-tight);
	resize: none;
	outline-color: var(--color-focus);
}

textarea::placeholder {
	color: var(--color-text-muted);
}

textarea:disabled,
textarea:read-only {
	color: var(--color-text-muted);
}
</style>
