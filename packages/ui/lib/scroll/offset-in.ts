import type { Attachment } from "svelte/attachments";

// Reports how far below the start of `scroller`'s content the element sits:
// at once, and again in the next frame after the scroller resizes or its
// content changes, as when a list above it grows.
export const offsetIn =
	(
		scroller: HTMLElement,
		report: (top: number) => void,
	): Attachment<HTMLElement> =>
	(element) => {
		let frame = 0;
		const measure = () => {
			frame = 0;
			report(
				element.getBoundingClientRect().top -
					scroller.getBoundingClientRect().top -
					scroller.clientTop +
					scroller.scrollTop,
			);
		};
		const later = () => {
			if (frame === 0) frame = requestAnimationFrame(measure);
		};
		measure();
		const resized = new ResizeObserver(later);
		resized.observe(scroller);
		const changed = new MutationObserver(later);
		changed.observe(scroller, { childList: true, subtree: true });
		return () => {
			cancelAnimationFrame(frame);
			resized.disconnect();
			changed.disconnect();
		};
	};
