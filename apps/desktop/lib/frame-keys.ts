import { keyFromEvent } from "@yaa/commands/key-chord";
import {
	type FrameKeyMessage,
	type FrameScrollAction,
	frameKeysMessage,
	ipcChannels,
	scrollFrameMessage,
} from "@yaa/contracts/window-messages";
import { type IpcMainEvent, ipcMain, type WebContents } from "electron";

// Scrolls the frame's scroller: the one around its focus, else the
// document, else its largest. Runs in the frame, which main alone can
// reach; it is a string because main's bundle is minified.
const scrollScript = (action: FrameScrollAction) => `((action) => {
	const scrolls = (el) => el.scrollHeight > el.clientHeight + 1 &&
		(el === document.scrollingElement ||
			/auto|scroll|overlay/.test(getComputedStyle(el).overflowY));
	let el = document.activeElement;
	while (el && !scrolls(el)) el = el.parentElement;
	if (!el && document.scrollingElement && scrolls(document.scrollingElement)) {
		el = document.scrollingElement;
	}
	if (!el) {
		el = [...document.querySelectorAll("*")].filter(scrolls).sort(
			(a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight,
		)[0];
	}
	if (!el) return;
	const half = (el === document.scrollingElement ? innerHeight : el.clientHeight) / 2;
	if (action === "first") el.scrollTo({ top: 0 });
	else if (action === "last") el.scrollTo({ top: el.scrollHeight });
	else el.scrollBy({ top: { next: 48, previous: -48, halfPageDown: half, halfPageUp: -half }[action] });
})(${JSON.stringify(action)})`;

// A frame, such as an artifact's page, gets the keys typed in it and the
// app's page never sees them. Main sees them first: it takes the keys the
// page asks for from a focused frame and hands them to the page, which runs
// them as its own (docs/spec/01-ui-layout-theming.md, Pages in frames). Only
// keys the user types, so a frame cannot run the app's commands.
export const routeFrameKeys = (contents: WebContents) => {
	let taken: ReadonlySet<string> = new Set();
	let all = false;
	const fromPage = (event: IpcMainEvent) =>
		event.sender === contents && event.senderFrame === contents.mainFrame;
	ipcMain.on(ipcChannels.frameKeys, (event, data: unknown) => {
		if (!fromPage(event)) return;
		const message = frameKeysMessage.parse(data);
		taken = new Set(message.keys);
		all = message.all;
	});
	ipcMain.on(ipcChannels.scrollFrame, (event, data: unknown) => {
		if (!fromPage(event)) return;
		const { action } = scrollFrameMessage.parse(data);
		const frame = contents.focusedFrame;
		if (frame === null || frame === contents.mainFrame) return;
		// A frame that went away since the key has nothing to scroll.
		frame.executeJavaScript(scrollScript(action)).catch(() => undefined);
	});
	contents.on("before-input-event", (event, input) => {
		if (input.type !== "keyDown") return;
		const frame = contents.focusedFrame;
		if (frame === null || frame === contents.mainFrame) return;
		const typed = {
			key: input.key,
			code: input.code,
			ctrlKey: input.control,
			shiftKey: input.shift,
			altKey: input.alt,
			metaKey: input.meta,
		};
		const key = keyFromEvent(typed);
		if (key === undefined || !(all || taken.has(key))) return;
		event.preventDefault();
		const message: FrameKeyMessage = {
			kind: "yaa:frame-key",
			...typed,
			repeat: input.isAutoRepeat,
		};
		contents.send(ipcChannels.frameKey, message);
	});
};
