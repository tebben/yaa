<script lang="ts">
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";

// A dialog over the whole window, in the browser's top layer, that traps
// focus, closes on Esc or a press on the backdrop and gives focus back to
// where it was.
let {
	label,
	onclose,
	children,
}: { label: string; onclose: () => void; children: Snippet } = $props();

const open: Attachment<HTMLDialogElement> = (dialog) => {
	dialog.showModal();
	return () => dialog.close();
};
</script>

<dialog
	class="modal"
	aria-label={label}
	{@attach open}
	{onclose}
	onkeydown={(event) => event.stopPropagation()}
	onpointerdown={(event) => {
		if (event.target === event.currentTarget) onclose();
	}}
>
	{@render children()}
</dialog>

<style>
.modal {
	width: min(56rem, calc(100% - 2 * var(--spacing-modal-inset)));
	max-height: calc(100% - 2 * var(--spacing-modal-inset));
	margin: auto;
	padding: 0;
	overflow: hidden auto;
	border: 1px solid var(--color-border-strong);
	border-radius: var(--radius-overlay);
	background: var(--color-surface);
	box-shadow: var(--shadow-overlay);
	color: var(--color-text);
	outline: none;
}
.modal::backdrop {
	background: color-mix(in srgb, var(--color-chrome) 60%, transparent);
}
</style>
