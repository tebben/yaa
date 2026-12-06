<script lang="ts">
import type { Snippet } from "svelte";
import type { HTMLTextareaAttributes } from "svelte/elements";

// A text box of several lines that grows with its text, from two lines up to
// eight. `action` is a button inside its top right corner, which the text
// keeps clear of. Other attributes, attachments included, go to the textarea.
let {
	value = $bindable(""),
	action,
	...textarea
}: Omit<HTMLTextareaAttributes, "class" | "children" | "rows"> & {
	action?: Snippet | undefined;
} = $props();
</script>

<div class={["field", { "with-action": action }]}>
	<textarea rows="2" {...textarea} bind:value></textarea>
	{#if action}
		<span class="action">{@render action()}</span>
	{/if}
</div>

<style>
/* Without an action the textarea lays out as if it stood alone. */
.field {
	display: contents;
}

.with-action {
	display: block;
	position: relative;
}

.action {
	position: absolute;
	/* Centres a row-high button on the first line of text. */
	top: var(--spacing-1);
	right: var(--spacing-1);
	display: flex;
}

textarea {
	display: block;
	field-sizing: content;
	width: 100%;
	min-height: calc(2lh + var(--spacing-3) + 2px);
	max-height: calc(8lh + var(--spacing-3) + 2px);
	padding: var(--spacing-1_5) var(--spacing-2);
	border: 1px solid
		color-mix(in srgb, var(--color-border-strong) 55%, var(--color-border));
	border-radius: var(--radius-control);
	background: var(--color-raised);
	color: var(--color-text);
	font-size: var(--text-sm);
	line-height: var(--leading-tight);
	resize: none;
	outline: none;
	transition: border-color 120ms ease;
}

.with-action textarea {
	padding-right: calc(var(--spacing-control) + var(--spacing-1));
}

textarea::placeholder {
	color: var(--color-text-muted);
}

textarea:disabled,
textarea:read-only {
	color: var(--color-text-muted);
}

textarea:not(:disabled, :read-only):hover {
	border-color: var(--color-border-strong);
}

textarea:focus:not(:disabled) {
	border-color: var(--color-focus);
}
</style>
