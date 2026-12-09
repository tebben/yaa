import type { JumpText } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";

export const JUMP_TEXT = "data-jump-text";

const readers = new WeakMap<Element, () => JumpText | undefined>();

// Marks an element whose text flash jump reads from `read`, such as a
// terminal's canvas, instead of from the element's content.
export const jumpText =
	(read: () => JumpText | undefined): Attachment<HTMLElement> =>
	(element) => {
		element.setAttribute(JUMP_TEXT, "");
		readers.set(element, read);
		return () => {
			element.removeAttribute(JUMP_TEXT);
			readers.delete(element);
		};
	};

// The text of a marked element as it is on screen now.
export const readJumpText = (element: Element) => readers.get(element)?.();
