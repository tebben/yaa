<script lang="ts">
import type { Snippet } from "svelte";
import type { Attachment } from "svelte/attachments";

// A dialog over the whole window, in the browser's top layer, that traps
// focus, closes on Esc or a press on the backdrop and gives focus back to
// where it was. The app runs no command while it is open; Esc first closes a
// menu open in it. A `large` one scrolls as a whole; a `medium` one, for reading
// one thing, is at most 80% of the window high and its content lays itself
// out in that height, scrolling a part of its own. A `small` one, for a
// question, is as wide as the palette. A `full` one fills the window but
// for the inset, for reading a document. `onkeydown` gets the keys typed
// anywhere in it, for a dialog with keys of its own.
let {
	label,
	size = "large",
	onclose,
	onkeydown,
	children,
}: {
	label: string;
	size?: "large" | "medium" | "small" | "full";
	onclose: () => void;
	onkeydown?: ((event: KeyboardEvent) => void) | undefined;
	children: Snippet;
} = $props();

// Set as the dialog goes, so its own closing then is not reported as the
// user's: a view may take a dialog down for a moment, such as to pick in the
// palette.
let gone = false;
const open: Attachment<HTMLDialogElement> = (dialog) => {
	dialog.showModal();
	return () => {
		gone = true;
		dialog.close();
	};
};
</script>

<dialog
	class={["modal", size]}
	aria-label={label}
	{@attach open}
	onclose={() => {
		if (!gone) onclose();
	}}
	{onkeydown}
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
.modal.medium {
	width: min(45rem, calc(100% - 2 * var(--spacing-modal-inset)));
	max-height: min(80%, calc(100% - 2 * var(--spacing-modal-inset)));
	overflow: hidden;
}
.modal.small {
	width: min(
		var(--spacing-palette),
		calc(100% - 2 * var(--spacing-modal-inset))
	);
	background: var(--color-overlay);
}
.modal.full {
	width: calc(100% - 2 * var(--spacing-modal-inset));
	height: calc(100% - 2 * var(--spacing-modal-inset));
	max-height: none;
	border-radius: var(--radius-panel);
	overflow: hidden;
}
/* Only while open: the browser hides a closed dialog by its display. */
.modal.medium[open],
.modal.full[open] {
	display: flex;
	flex-direction: column;
}
.modal::backdrop {
	background: color-mix(in srgb, var(--color-chrome) 60%, transparent);
}
</style>
