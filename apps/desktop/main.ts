// Electron main: starts the core if none runs, creates the window, carries
// the window's messages to the core and shows the system dialogs the core
// asks for. No business logic lives here (docs/spec/00-overview.md,
// docs/decisions/0018-core-transport-messageport.md).

import { createRequire } from "node:module";
import { join } from "node:path";
import { rgPath } from "@vscode/ripgrep";
import { appOrigin, artifactScheme } from "@yaa/contracts/app-urls";
import { devInstance } from "@yaa/contracts/dev-instance";
import { ipcChannels } from "@yaa/contracts/window-messages";
import {
	app,
	BrowserWindow,
	clipboard,
	dialog,
	ipcMain,
	MessageChannelMain,
	type OpenDialogOptions,
	shell,
	type WebContents,
} from "electron";
import { getLoadablePath } from "sqlite-vec";
import { BACKGROUND_FLAG, loginProgram } from "./autostart.ts";
import { COPIED_FILE_FORMATS, copiedFilePaths } from "./copied-files.ts";
import { setAppMenu } from "./lib/app-menu.ts";
import { registerSchemes, serveAppScheme } from "./lib/app-protocol.ts";
import { serveArtifactScheme } from "./lib/artifact-protocol.ts";
import { createLoginItem } from "./lib/background.ts";
import {
	artifactPolicy,
	contentSecurityPolicy,
} from "./lib/content-security-policy.ts";
import { routeFrameKeys } from "./lib/frame-keys.ts";
import { styleFrames } from "./lib/frame-style.ts";
import { serveKbFileScheme } from "./lib/kb-file-protocol.ts";
import { createKeyring } from "./lib/keyring.ts";
import { createNotifications } from "./lib/notifications.ts";
import { createOsLinks } from "./lib/os-links.ts";
import { connectService, type ServiceClient } from "./lib/service-client.ts";
import { childEnvironment } from "./lib/shell-environment.ts";
import { createUpdater } from "./lib/updater.ts";
import { hardenSession, openWindow } from "./lib/window.ts";
import { linuxPasswordStore } from "./password-store.ts";

// Dev mode, set by scripts/dev.ts and scripts/smoke.ts: its own data
// folder, debug logs and the dev-only plugins. The dev server URL, set by
// dev.ts only, loads the renderer from Vite instead of the build, and the
// plugins folder the built-in plugins from the repository.
// A packaged app runs only what it ships with.
const dev = process.env["YAA_DEV"] === "1";
const devServerUrl = app.isPackaged
	? undefined
	: process.env["YAA_DEV_SERVER_URL"];
const here = import.meta.dirname;
// Packaged, the plugins, the modules they import and the programs sit
// outside the app's archive, which programs cannot be run from.
const resources = app.isPackaged ? process.resourcesPath : here;
const pluginsDir = app.isPackaged
	? join(resources, "plugins")
	: (process.env["YAA_PLUGINS_DIR"] ?? join(here, "plugins"));
// The dev-only plugins, built apart so that the packages leave them out; the
// smoke test names them, a package never has them.
const devPluginsDir = dev ? process.env["YAA_DEV_PLUGINS_DIR"] : undefined;
const unpacked = (path: string) =>
	path.replace("app.asar", "app.asar.unpacked");
// esbuild looks for its program beside itself, inside the archive. Its
// platform's package holds it, in `bin` but on Windows.
const esbuildBinary = () => {
	const esbuild = createRequire(import.meta.url).resolve("esbuild");
	const program = process.platform === "win32" ? "esbuild.exe" : "bin/esbuild";
	return unpacked(
		createRequire(esbuild).resolve(
			`@esbuild/${process.platform}-${process.arch}/${program}`,
		),
	);
};
const ripgrepPath = unpacked(rgPath);
// The folder picker's title when adding a project.
const ADD_PROJECT_TITLE = "Add project: choose a git repository";
const vecExtension = unpacked(getLoadablePath());

// Dev mode keeps its own settings, database and logs, so a development
// build never migrates the database the installed app uses. Each worktree of
// this repository gets its own.
app.setName(dev ? devInstance(process.env["YAA_WORKTREE_INDEX"]).name : "yaa");
registerSchemes();
// Windows shows a notification only for the app the installer registered,
// by its id (electron-builder.yml).
if (process.platform === "win32") app.setAppUserModelId("io.github.tebben.yaa");
const passwordStore = linuxPasswordStore({
	platform: process.platform,
	hasSwitch: app.commandLine.hasSwitch("password-store"),
	env: process.env,
});
if (passwordStore !== undefined) {
	app.commandLine.appendSwitch("password-store", passwordStore);
}

const givePort = (core: ServiceClient, contents: WebContents) => {
	const { port1, port2 } = new MessageChannelMain();
	core.connect(port1);
	contents.postMessage(ipcChannels.corePort, null, [port2]);
};

// Started at login, or by yaa-kb: the core starts, and no window opens.
const background = process.argv.includes(BACKGROUND_FLAG);
// An AppImage's files are there only while the program it started runs, so
// the app stays, without a window, while the core it started runs on.
const anchored = process.env["APPIMAGE"] !== undefined;

// One app per data folder: a second start, such as from the launcher while
// the first runs without a window, opens the first one's window.
if (!app.requestSingleInstanceLock()) {
	app.quit();
} else {
	app.whenReady().then(start);
}

function start() {
	const data = app.getPath("userData");
	// The logs beside the settings and the database on every system, as Linux
	// and Windows keep them; macOS would put them in ~/Library/Logs.
	app.setAppLogsPath(join(data, "logs"));
	// Beside the settings, in the data folder.
	const userPluginsDir = join(data, "plugins");
	setAppMenu();
	const policy = contentSecurityPolicy(devServerUrl);
	// The origin of the app's page, which alone frames and reads artifacts.
	const page = new URL(devServerUrl ?? appOrigin).origin;
	const artifacts = artifactPolicy(page);
	hardenSession((url) =>
		url.startsWith(`${artifactScheme}:`) ? artifacts : policy,
	);
	serveAppScheme({
		renderer: devServerUrl === undefined ? join(here, "renderer") : undefined,
		plugins: [
			pluginsDir,
			...(devPluginsDir === undefined ? [] : [devPluginsDir]),
			userPluginsDir,
		],
	});
	// Core keeps them there (packages/core/lib/start-core.ts).
	serveArtifactScheme(join(data, "artifacts"), page);
	// The KB keeps its originals there (packages/core/lib/kb/knowledge.ts).
	serveKbFileScheme(join(data, "kb"), page);

	const environment = childEnvironment({
		own: process.env,
		packaged: app.isPackaged,
		stored: join(data, "login-environment.json"),
		log: (record) => core.log(record),
	});
	const updater = createUpdater({
		enabled: app.isPackaged && !dev,
		onState: (state) => core.update(state),
		log: (record) => core.log(record),
	});
	const keyring = createKeyring();
	const notifications = createNotifications({
		icon: join(here, "icon.png"),
		window: () => BrowserWindow.getAllWindows()[0],
		onClick: (link) => {
			showWindow();
			if (link !== undefined) core.openLink(link);
		},
	});
	const links = createOsLinks({
		open: (link) => {
			showWindow();
			core.openLink(link);
		},
	});
	const loginItem = createLoginItem({
		packaged: app.isPackaged,
		log: (record) => core.log(record),
	});
	// Whether the core runs on once the app quits, as its settings say.
	let keepRunning = false;
	// The user quits yaa with its core, from the palette.
	let quitAll = false;
	const core = connectService({
		start: {
			dataDir: data,
			logDir: app.getPath("logs"),
			pluginsDir,
			devPluginsDir,
			userPluginsDir,
			pluginBuild: {
				watcher: join(here, "plugin-watcher.js"),
				modulesDir: join(resources, "plugin-modules", "node_modules"),
				...(app.isPackaged ? { esbuildBinary: esbuildBinary() } : {}),
			},
			mcpBridge: join(here, "mcp-bridge.js"),
			ripgrepPath,
			vecExtension,
			boot: join(here, "boot.js"),
			compileCache: join(data, "compile-cache"),
			bundles: {
				core: join(here, "core.js"),
				"plugin-host": join(here, "plugin-host.js"),
				kb: join(here, "kb.js"),
				"yaa-kb": join(here, "yaa-kb.js"),
			},
			app: app.isPackaged
				? [loginProgram(process.execPath, process.env)]
				: [process.execPath, join(here, "main.js")],
			dev,
		},
		environment,
		dev,
		onUpdateCheck: updater.check,
		onUpdateInstall: updater.install,
		onPick: async (target) => {
			const options: OpenDialogOptions =
				target === "files"
					? { properties: ["openFile", "multiSelections"] }
					: target === "repository"
						? {
								title: ADD_PROJECT_TITLE,
								// macOS shows no title, only the message.
								message: ADD_PROJECT_TITLE,
								buttonLabel: "Add project",
								properties: ["openDirectory"],
							}
						: { properties: ["openDirectory"] };
			const focused = BrowserWindow.getFocusedWindow();
			const { canceled, filePaths } = await (focused === null
				? dialog.showOpenDialog(options)
				: dialog.showOpenDialog(focused, options));
			return canceled ? [] : filePaths;
		},
		onReveal: (path, open) => {
			if (open) void shell.openPath(path);
			else shell.showItemInFolder(path);
		},
		onCopy: (text) => clipboard.writeText(text),
		onCopiedFiles: async () => {
			for (const item of await clipboard.read()) {
				const format = COPIED_FILE_FORMATS.find((type) =>
					item.types.includes(type),
				);
				if (format === undefined) continue;
				const data = await item.getType(format);
				if ("text" in data) return copiedFilePaths(await data.text());
			}
			return [];
		},
		onNotify: notifications.show,
		onBadge: notifications.badge,
		onSecretDecrypt: keyring.decrypt,
		onBackground: (keep, login) => {
			keepRunning = keep;
			loginItem(login);
			// Started at login: with the core running, the app has nothing more
			// to do, unless the core's files are the AppImage's.
			if (background && window === undefined && !anchored) app.quit();
		},
		onQuit: () => {
			quitAll = true;
			app.quit();
		},
		onFailure: (why) => {
			const log = join(app.getPath("logs"), "yaa.log");
			dialog.showErrorBox("yaa stopped", `${why} The reason is in ${log}.`);
			quitAll = true;
			app.quit();
		},
	});
	// The AppImage's launcher turns the sandbox off where the system blocks
	// the user namespaces it needs; the app never does
	// (docs/spec/12-stack-packaging.md). The doctor says so.
	const sandboxed = !app.commandLine.hasSwitch("no-sandbox");
	core.update(updater.state());
	core.sandbox(sandboxed);
	core.onRestart(() => {
		core.update(updater.state());
		core.sandbox(sandboxed);
		for (const each of BrowserWindow.getAllWindows()) {
			givePort(core, each.webContents);
		}
	});
	ipcMain.on(ipcChannels.connectCore, (event) => {
		if (event.senderFrame !== event.sender.mainFrame) return;
		givePort(core, event.sender);
		links.pageConnected();
	});
	// Quitting waits for the core to end the agents and programs it started,
	// unless it runs on in the background. One started in the background
	// stops by itself once nothing is connected.
	let coreLeft = false;
	app.on("will-quit", (event) => {
		if (coreLeft) return;
		event.preventDefault();
		void core.quit(quitAll || (!keepRunning && !background)).then(() => {
			coreLeft = true;
			app.quit();
		});
	});

	// The window, opened at start unless yaa started in the background, and
	// again from a notification or a second start.
	let window: BrowserWindow | undefined;
	// Core notifies only while the window is not in front; a new core is told
	// again.
	const focus = () => {
		const focused = window?.isFocused() ?? false;
		if (focused) window?.flashFrame(false);
		core.windowFocus(focused);
	};
	core.onRestart(focus);
	function showWindow() {
		if (window !== undefined) {
			if (window.isMinimized()) window.restore();
			window.show();
			window.focus();
			return;
		}
		const opened = openWindow({
			preload: join(here, "preload.cjs"),
			url: devServerUrl ?? `${appOrigin}/index.html`,
		});
		window = opened;
		routeFrameKeys(opened.webContents);
		styleFrames(opened.webContents);
		opened.on("focus", focus);
		opened.on("blur", focus);
		opened.on("closed", () => {
			window = undefined;
			focus();
		});
		focus();
	}
	app.on("second-instance", (_event, args) => {
		showWindow();
		links.started(args);
	});
	app.on("activate", showWindow);
	// Closing the window quits the app; the core runs on if the setting says
	// so. An AppImage's app stays without a window while its core runs on.
	app.on("window-all-closed", () => {
		if (!(keepRunning && anchored)) app.quit();
	});
	if (background) focus();
	else showWindow();
}
