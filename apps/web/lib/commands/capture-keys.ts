import type { CapturingWidget } from "@yaa/plugin-api/ui";
import type { Attachment } from "svelte/attachments";

const CAPTURES = "data-captures-keys";

// Whether keys in a marked element are text now, by element.
const typing = new WeakMap<Element, () => boolean>();

const always = () => true;

// Marks an element that takes the keyboard for itself, such as a terminal:
// while focus is inside it, only the keys that widget gives up to the app
// reach the commands, and the leader while `takesText` says keys there are
// not text (docs/spec/01-ui-layout-theming.md, Passthrough).
export const captureKeys =
	(
		widget: CapturingWidget,
		takesText: () => boolean = always,
	): Attachment<HTMLElement> =>
	(element) => {
		element.setAttribute(CAPTURES, widget);
		typing.set(element, takesText);
		return () => {
			element.removeAttribute(CAPTURES);
			typing.delete(element);
		};
	};

// The widget that has the keyboard where the key was pressed, if one does,
// and whether it takes the key as text.
export const capturedBy = (
	target: EventTarget | null,
): { widget: CapturingWidget; takesText(): boolean } | undefined => {
	if (!(target instanceof Element)) return undefined;
	const element = target.closest(`[${CAPTURES}]`);
	const widget = element?.getAttribute(CAPTURES);
	if (
		element === null ||
		(widget !== "terminal" && widget !== "editor" && widget !== "game")
	) {
		return undefined;
	}
	return { widget, takesText: typing.get(element) ?? always };
};
