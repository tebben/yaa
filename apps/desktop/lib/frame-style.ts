import { artifactScheme } from "@yaa/contracts/app-urls";
import { frameStyleMessage, ipcChannels } from "@yaa/contracts/window-messages";
import { ipcMain, type WebContents, type WebFrameMain } from "electron";

// Gives an artifact's page in a frame the app's thin scrollbar in the
// theme's colour. The rules sit first in the head, in a layer of their own,
// so any style of the page wins over them; a page that styles
// ::-webkit-scrollbar keeps none, since Chromium drops those once
// scrollbar-color is set. Checked again at load, for the page's linked
// sheets. Runs in the frame, which main alone can reach; it is a string
// because main's bundle is minified.
const styleScript = (scrollbar: string) => `((scrollbar) => {
	const apply = () => {
		let style = document.querySelector("style[data-yaa-scrollbar]");
		const own = [...document.styleSheets].some((sheet) => {
			try {
				return [...sheet.cssRules].some((rule) => rule.cssText.includes("-webkit-scrollbar"));
			} catch {
				return false;
			}
		});
		if (own) {
			style?.remove();
			return;
		}
		if (style === null) {
			style = document.createElement("style");
			style.dataset.yaaScrollbar = "";
			style.textContent = "@layer yaa-scrollbar { :where(html) {} :where(*) { scrollbar-width: thin; } }";
			(document.head ?? document.documentElement).prepend(style);
		}
		style.sheet.cssRules[0].cssRules[0].style.setProperty("scrollbar-color", scrollbar + " transparent");
	};
	apply();
	if (document.readyState !== "complete") addEventListener("load", apply, { once: true });
})(${JSON.stringify(scrollbar)})`;

const isArtifact = (frame: WebFrameMain) =>
	frame.url.startsWith(`${artifactScheme}:`);

// The page sends the theme's colour at start and on each change
// (docs/spec/01-ui-layout-theming.md, Pages in frames); main styles each
// artifact frame as its page is ready, and the open ones again on a change.
export const styleFrames = (contents: WebContents) => {
	let scrollbar: string | undefined;
	const style = (frame: WebFrameMain) => {
		if (scrollbar === undefined || !isArtifact(frame)) return;
		// A frame that went away since has nothing to style.
		frame.executeJavaScript(styleScript(scrollbar)).catch(() => undefined);
	};
	ipcMain.on(ipcChannels.frameStyle, (event, data: unknown) => {
		if (event.sender !== contents || event.senderFrame !== contents.mainFrame)
			return;
		scrollbar = frameStyleMessage.parse(data).scrollbar;
		for (const frame of contents.mainFrame.framesInSubtree) style(frame);
	});
	contents.on("frame-created", (_event, { frame }) => {
		frame?.on("dom-ready", () => style(frame));
	});
};
