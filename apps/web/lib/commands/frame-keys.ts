import {
	type FrameKeysMessage,
	type FrameScrollAction,
	frameKeyMessage,
	type ScrollFrameMessage,
} from "@yaa/contracts/window-messages";

// A frame, such as an artifact's page, gets the keys typed in it, and this
// page never sees them. Main takes the keys asked for here from a focused
// frame and hands them back through the preload
// (docs/spec/01-ui-layout-theming.md, Pages in frames).

const origin = window.location.origin;

// The keys main takes from a focused frame, or every key while `all` holds.
export const takeFrameKeys = (keys: readonly string[], all: boolean) => {
	const message: FrameKeysMessage = {
		kind: "yaa:frame-keys",
		keys: [...keys],
		all,
	};
	window.postMessage(message, origin);
};

// Scrolls the focused frame, which this page cannot reach.
export const scrollFrame = (action: FrameScrollAction) => {
	const message: ScrollFrameMessage = { kind: "yaa:scroll-frame", action };
	window.postMessage(message, origin);
};

// Whether focus is in a frame, where keys reach the app only through main.
export const frameHasFocus = () =>
	document.activeElement instanceof HTMLIFrameElement;

// Presses each key main took on the frame's element, so it reaches the
// app's key handling as a key typed there would.
export const receiveFrameKeys = () => {
	window.addEventListener("message", (event) => {
		if (event.source !== window || event.origin !== origin) return;
		const parsed = frameKeyMessage.safeParse(event.data);
		if (!parsed.success) return;
		const { key, code, ctrlKey, shiftKey, altKey, metaKey, repeat } =
			parsed.data;
		const target = document.activeElement ?? document.body;
		target.dispatchEvent(
			new KeyboardEvent("keydown", {
				key,
				code,
				ctrlKey,
				shiftKey,
				altKey,
				metaKey,
				repeat,
				bubbles: true,
				cancelable: true,
			}),
		);
	});
};
