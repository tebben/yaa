// The preload passes messages between the page and main: the page's port to
// the core (docs/decisions/0018-core-transport-messageport.md) and the keys
// and style of frames (docs/spec/01-ui-layout-theming.md, Pages in frames).
import {
	type CorePortMessage,
	connectCoreMessage,
	frameKeysMessage,
	frameStyleMessage,
	ipcChannels,
	scrollFrameMessage,
} from "@yaa/contracts/window-messages";
import { ipcRenderer } from "electron";

const origin = window.location.origin;

window.addEventListener("message", (event) => {
	if (event.source !== window || event.origin !== origin) return;
	if (connectCoreMessage.safeParse(event.data).success) {
		ipcRenderer.send(ipcChannels.connectCore);
		return;
	}
	const keys = frameKeysMessage.safeParse(event.data);
	if (keys.success) {
		ipcRenderer.send(ipcChannels.frameKeys, keys.data);
		return;
	}
	const scroll = scrollFrameMessage.safeParse(event.data);
	if (scroll.success) {
		ipcRenderer.send(ipcChannels.scrollFrame, scroll.data);
		return;
	}
	const style = frameStyleMessage.safeParse(event.data);
	if (style.success) ipcRenderer.send(ipcChannels.frameStyle, style.data);
});

ipcRenderer.on(ipcChannels.corePort, (event) => {
	const message: CorePortMessage = { kind: "yaa:core-port" };
	window.postMessage(message, origin, event.ports);
});

// The page checks it, as it does every message.
ipcRenderer.on(ipcChannels.frameKey, (_event, key: unknown) => {
	window.postMessage(key, origin);
});
