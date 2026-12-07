import type { VirtualRowsAlign } from "./virtual-rows.ts";

// A virtual list hides a row it has just rendered until it has measured it,
// which happens after layout, and a hidden element takes no focus. Long jumps
// can trigger more than one measurement pass before the row settles in view.
const FRAMES = 12;

const nextFrame = () =>
	new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export type FocusShownOptions = {
	align?: VirtualRowsAlign | undefined;
	isCurrent?: (() => boolean) | undefined;
};

// Focuses the element in `list` that `selector` finds, once it is shown: at
// once, or within a few frames for a row a virtual list has just rendered.
export const focusShown = async (
	list: HTMLElement,
	selector: string,
	options?: FocusShownOptions,
): Promise<boolean> => {
	const block = options?.align ?? "nearest";
	const current = options?.isCurrent ?? (() => true);
	for (let frame = 0; frame <= FRAMES; frame++) {
		if (!current()) return false;
		const element = list.querySelector<HTMLElement>(selector);
		if (element?.checkVisibility({ visibilityProperty: true })) {
			element.focus({ focusVisible: true });
			element.scrollIntoView({ block, inline: "nearest" });
			// Wait a frame for virtua's measurement pass to settle after jumping,
			// then keep the focused row aligned if scrollHeight shifted.
			await nextFrame();
			if (!current()) return false;
			if (document.activeElement === element) {
				element.scrollIntoView({ block, inline: "nearest" });
			}
			return true;
		}
		await nextFrame();
	}
	return false;
};
