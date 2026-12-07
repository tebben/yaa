import type { Attachment } from "svelte/attachments";

// Holds what the element shows for a while, such as a failure or a view's
// Undo, while the pointer is over it or focus is in it. It lets go when
// both have left, and when the element goes, which takes the pointer with it
// without a pointerleave.
export const holdWhileOver =
	(hold: (held: boolean) => void): Attachment<HTMLElement> =>
	(element) => {
		// The pointer may be on it already, as when it shows under a pointer
		// that has not moved.
		let over = element.matches(":hover");
		let focused = element.contains(document.activeElement);
		const update = () => hold(over || focused);
		const enter = () => {
			over = true;
			update();
		};
		const leave = () => {
			over = false;
			update();
		};
		const focusIn = () => {
			focused = true;
			update();
		};
		const focusOut = (event: FocusEvent) => {
			if (
				event.relatedTarget instanceof Node &&
				element.contains(event.relatedTarget)
			) {
				return;
			}
			focused = false;
			update();
		};
		element.addEventListener("pointerenter", enter);
		element.addEventListener("pointerleave", leave);
		element.addEventListener("focusin", focusIn);
		element.addEventListener("focusout", focusOut);
		update();
		return () => {
			element.removeEventListener("pointerenter", enter);
			element.removeEventListener("pointerleave", leave);
			element.removeEventListener("focusin", focusIn);
			element.removeEventListener("focusout", focusOut);
			hold(false);
		};
	};
