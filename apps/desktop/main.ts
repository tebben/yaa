// Electron main: creates the window, forks the core, hands out ports and
// shows the system dialogs the core asks for. No business logic lives here
// (docs/spec/00-overview.md).

import { createRequire } from "node:module";
import { join } from "node:path";
import { rgPath } from "@vscode/ripgrep";
import { appOrigin, artifactScheme } from "@yaa/contracts/app-urls";
import { devInstance } from "@yaa/contracts/dev-instance";
import type { ChildProcess } from "@yaa/contracts/process-control";
import { ipcChannels } from "@yaa/contracts/window-messages";
import {
	app,
	BrowserWindow,
	clipboard,
	dialog,
	ipcMain,
	Menu,
	MessageChannelMain,
	type OpenDialogOptions,
	shell,
	type WebContents,
} from "electron";
import { getLoadablePath } from "sqlite-vec";
import { registerSchemes, serveAppScheme } from "./lib/app-protocol.ts";
import { serveArtifactScheme } from "./lib/artifact-protocol.ts";
import { createChildProcess } from "./lib/child-process.ts";
import {
	artifactPolicy,
	contentSecurityPolicy,
} from "./lib/content-security-policy.ts";
import { type CoreProcess, startCoreProcess } from "./lib/core-process.ts";
import { forkNode } from "./lib/fork-node.ts";
import { routeFrameKeys } from "./lib/frame-keys.ts";
import { styleFrames } from "./lib/frame-style.ts";
import { createKeyring } from "./lib/keyring.ts";
import { createNotifications } from "./lib/notifications.ts";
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
// esbuild looks for its program beside itself, inside the archive.
const esbuildBinary = () => {
	const esbuild = createRequire(import.meta.url).resolve("esbuild");
	return unpacked(
		createRequire(esbuild).resolve("@esbuild/linux-x64/bin/esbuild"),
	);
};
const ripgrepPath = unpacked(rgPath);
const vecExtension = unpacked(getLoadablePath());

// Dev mode keeps its own settings, database and logs, so a development
// build never migrates the database the installed app uses. Each worktree of
// this repository gets its own.
app.setName(dev ? devInstance(process.env["YAA_WORKTREE_INDEX"]).name : "yaa");
registerSchemes();
const passwordStore = linuxPasswordStore({
	platform: process.platform,
	hasSwitch: app.commandLine.hasSwitch("password-store"),
	env: process.env,
});
if (passwordStore !== undefined) {
	app.commandLine.appendSwitch("password-store", passwordStore);
}

const givePort = (core: CoreProcess, contents: WebContents) => {
	const { port1, port2 } = new MessageChannelMain();
	core.connect(port1);
	contents.postMessage(ipcChannels.corePort, null, [port2]);
};

app.whenReady().then(() => {
	// Beside the settings, in the data folder.
	const userPluginsDir = join(app.getPath("userData"), "plugins");
	// Replaces the default menu, so its accelerators never take app keys.
	Menu.setApplicationMenu(null);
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
	serveArtifactScheme(join(app.getPath("userData"), "artifacts"), page);

	const environment = childEnvironment({
		own: process.env,
		packaged: app.isPackaged,
		stored: join(app.getPath("userData"), "login-environment.json"),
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
		onClick: (worktree) => core.notificationClicked(worktree),
	});
	const fork = forkNode(
		join(here, "boot.js"),
		join(app.getPath("userData"), "compile-cache"),
	);
	const forkChild = (child: ChildProcess) =>
		createChildProcess({
			child,
			entry: join(here, `${child}.js`),
			forkNode: fork,
			environment,
			onPort: (port, id) => core.connectChild(child, port, id),
			log: (record) => core.log(record),
		});
	const children: Record<ChildProcess, ReturnType<typeof forkChild>> = {
		"plugin-host": forkChild("plugin-host"),
		kb: forkChild("kb"),
	};
	const stopChildren = () => {
		for (const child of Object.values(children)) child.stop();
	};
	const core = startCoreProcess({
		entry: join(here, "core.js"),
		forkNode: fork,
		start: {
			kind: "start",
			dataDir: app.getPath("userData"),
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
			dev,
		},
		environment,
		onStartChild: (child, id) => void children[child].start(id),
		onStopChild: (child) => children[child].stop(),
		onUpdateCheck: updater.check,
		onUpdateInstall: updater.install,
		onPick: async (target) => {
			const options: OpenDialogOptions = {
				properties:
					target === "folder"
						? ["openDirectory"]
						: ["openFile", "multiSelections"],
			};
			const window = BrowserWindow.getFocusedWindow();
			const { canceled, filePaths } = await (window === null
				? dialog.showOpenDialog(options)
				: dialog.showOpenDialog(window, options));
			return canceled ? [] : filePaths;
		},
		onReveal: (path, open) => {
			if (open) void shell.openPath(path);
			else shell.showItemInFolder(path);
		},
		onCopy: (text) => clipboard.writeText(text),
		onNotify: notifications.show,
		onBadge: notifications.badge,
		onSecretStatus: keyring.status,
		onSecretEncrypt: keyring.encrypt,
		onSecretDecrypt: keyring.decrypt,
		onFailure: (why) => {
			const log = join(app.getPath("logs"), "yaa.log");
			dialog.showErrorBox("yaa stopped", `${why} The reason is in ${log}.`);
			app.quit();
		},
	});
	core.update(updater.state());
	core.onRestart(() => {
		core.update(updater.state());
		// The children's ports went with the old core; the new core asks for
		// children of its own.
		stopChildren();
		for (const window of BrowserWindow.getAllWindows()) {
			givePort(core, window.webContents);
		}
	});
	ipcMain.on(ipcChannels.connectCore, (event) => {
		if (event.senderFrame !== event.sender.mainFrame) return;
		givePort(core, event.sender);
	});
	// Quitting waits for the core to end the agents and programs it started:
	// an app that exits at once may take the core with it before it does.
	let coreStopped = false;
	app.on("will-quit", (event) => {
		if (coreStopped) return;
		event.preventDefault();
		// Core first: it would see a host that went as a crash, and fail what
		// waits on it, in its chats too.
		void core.stop().then(() => {
			coreStopped = true;
			stopChildren();
			app.quit();
		});
	});

	const window = openWindow({
		preload: join(here, "preload.cjs"),
		url: devServerUrl ?? `${appOrigin}/index.html`,
	});
	routeFrameKeys(window.webContents);
	styleFrames(window.webContents);
	// Core notifies only while the window is not in front; a new core is told
	// again.
	const focus = () => {
		const focused = window.isFocused();
		if (focused) window.flashFrame(false);
		core.windowFocus(focused);
	};
	window.on("focus", focus);
	window.on("blur", focus);
	core.onRestart(focus);
	focus();
});

app.on("window-all-closed", () => app.quit());
