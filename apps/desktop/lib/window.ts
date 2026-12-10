import { artifactScheme } from "@yaa/contracts/app-urls";
import { BrowserWindow, session, shell } from "electron";

type WindowOptions = { preload: string; url: string };

// How long a press lets a frame open a web link: Chromium's transient
// activation.
const ACTIVATION_MS = 5000;

// Applies to every page of the default session: a CSP on every response,
// the app's own schemes included, by its URL, and no permissions granted to
// web content. Chromium's PDF viewer, an extension built into Electron, keeps
// its own policy, which the app's would stop from running.
export const hardenSession = (policy: (url: string) => string) => {
	session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
		if (details.url.startsWith("chrome-extension:")) {
			callback({});
			return;
		}
		callback({
			responseHeaders: {
				...details.responseHeaders,
				"Content-Security-Policy": [policy(details.url)],
			},
		});
	});
	session.defaultSession.setPermissionRequestHandler((_c, _p, callback) =>
		callback(false),
	);
	session.defaultSession.setPermissionCheckHandler(() => false);
};

export const openWindow = ({ preload, url }: WindowOptions): BrowserWindow => {
	const window = new BrowserWindow({
		width: 1440,
		height: 900,
		show: false,
		webPreferences: {
			preload,
			contextIsolation: true,
			sandbox: true,
			nodeIntegration: false,
			webviewTag: false,
			// Chromium's PDF viewer, the one plugin Electron has, shows a PDF
			// artifact in its frame.
			plugins: true,
			spellcheck: false,
			// A throttled page takes in terminal output about once a second, which
			// would pause the program in a terminal while the window is hidden.
			backgroundThrottling: false,
		},
	});
	// The app opens no second window: a web link goes to the browser.
	window.webContents.setWindowOpenHandler(({ url: target }) => {
		if (["http:", "https:"].includes(new URL(target).protocol)) {
			void shell.openExternal(target);
		}
		return { action: "deny" };
	});
	// Reloads stay allowed; leaving the app's own origin is not. Compared by
	// scheme and host, because URL gives yaa:// an opaque origin.
	const app = new URL(url);
	window.webContents.on("will-navigate", (event) => {
		const target = new URL(event.url);
		if (target.protocol !== app.protocol || target.host !== app.host) {
			event.preventDefault();
		}
	});
	// When the user last pressed a key or button, as Chromium's activation of
	// a page: a navigation does not say whether a gesture started it.
	let activated = Number.NEGATIVE_INFINITY;
	window.webContents.on("input-event", (_event, input) => {
		if (["mouseDown", "keyDown", "rawKeyDown"].includes(input.type)) {
			activated = Date.now();
		}
	});
	// A frame shows an artifact and stays on it: a web link in it goes to the
	// browser, once per press of the user's, and anything else is not
	// followed. A PDF artifact shows in the PDF viewer's frame, the one
	// extension the app has.
	window.webContents.on("will-frame-navigate", (event) => {
		if (event.isMainFrame) return;
		const target = new URL(event.url);
		if ([`${artifactScheme}:`, "chrome-extension:"].includes(target.protocol)) {
			return;
		}
		event.preventDefault();
		if (!["http:", "https:"].includes(target.protocol)) return;
		if (Date.now() - activated > ACTIVATION_MS) return;
		activated = Number.NEGATIVE_INFINITY;
		void shell.openExternal(event.url);
	});
	window.once("ready-to-show", () => window.show());
	void window.loadURL(url);
	return window;
};
