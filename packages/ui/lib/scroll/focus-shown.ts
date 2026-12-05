// A virtual list hides a row it has just rendered until it has measured it,
// which happens after layout, and a hidden element takes no focus.
const FRAMES = 3;

const nextFrame = () =>
	new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

// Focuses the element in `list` that `selector` finds, once it is shown: at
// once, or within a few frames for a row a virtual list has just rendered.
export const focusShown = async (list: HTMLElement, selector: string) => {
	for (let frame = 0; frame <= FRAMES; frame++) {
		const element = list.querySelector<HTMLElement>(selector);
		if (element?.checkVisibility({ visibilityProperty: true })) {
			element.focus({ focusVisible: true });
			return;
		}
		await nextFrame();
	}
};
