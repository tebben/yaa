import type { FrameStyleMessage } from "@yaa/contracts/window-messages";

// Hands main the theme's scrollbar colour, which it gives the artifact pages
// in frames, since this page cannot reach them
// (docs/spec/01-ui-layout-theming.md, Pages in frames).
export const styleFrames = () => {
	const message: FrameStyleMessage = {
		kind: "yaa:frame-style",
		scrollbar: getComputedStyle(document.documentElement)
			.getPropertyValue("--color-border-strong")
			.trim(),
	};
	window.postMessage(message, window.location.origin);
};
