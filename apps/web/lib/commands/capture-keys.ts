import type { CapturingWidget } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";

const CAPTURES = "data-captures-keys";

// Marks an element that takes the keyboard for itself, such as a terminal:
// while focus is inside it, only the keys that widget gives up to the app
// reach the commands (docs/spec/01-ui-layout-theming.md, Passthrough).
export const captureKeys =
	(widget: CapturingWidget): Attachment<HTMLElement> =>
	(element) => {
		element.setAttribute(CAPTURES, widget);
		return () => element.removeAttribute(CAPTURES);
	};

// The widget that has the keyboard where the key was pressed, if one does.
export const capturedBy = (
	target: EventTarget | null,
): CapturingWidget | undefined => {
	if (!(target instanceof Element)) return undefined;
	const widget = target.closest(`[${CAPTURES}]`)?.getAttribute(CAPTURES);
	return widget === "terminal" || widget === "editor" ? widget : undefined;
};
