import * as z from "zod";
import { yaaLink } from "./links.ts";
import { logRecord } from "./log.ts";
import { notification } from "./notifications.ts";
import { updateState } from "./updates.ts";

// What passes between yaa's processes outside the core protocol
// (docs/decisions/0018-core-transport-messageport.md): the core runs as a service of its
// own, which the app (Electron main) starts and talks to over the core's
// socket, and which forks the plugin host and the knowledge base itself.

// What core builds plugins with: the watcher module, the folder of modules
// a plugin may import, and esbuild's program where esbuild cannot find it
// itself, as in a packaged app.
const pluginBuild = z.object({
	watcher: z.string(),
	modulesDir: z.string(),
	esbuildBinary: z.string().optional(),
});

export type PluginBuild = z.infer<typeof pluginBuild>;

// The processes core forks, beside itself (docs/spec/00-overview.md).
export const childProcess = z.enum(["plugin-host", "kb"]);

// How the app starts the core: where it keeps its data and finds the
// plugins, what builds them, the programs it runs and the bundles it forks.
// Passed in the environment as YAA_SERVICE_START, as JSON.
export const serviceStart = z.object({
	dataDir: z.string(),
	logDir: z.string(),
	pluginsDir: z.string(),
	// More built-in plugins, dev-only ones, in dev mode.
	devPluginsDir: z.string().optional(),
	// The user's own plugins, which core builds from source.
	userPluginsDir: z.string(),
	pluginBuild,
	// The program an agent starts to reach yaa's tools.
	mcpBridge: z.string(),
	ripgrepPath: z.string(),
	// sqlite-vec's loadable extension, which the knowledge base loads.
	vecExtension: z.string(),
	// What runs the core and its children with Node's compile cache, and
	// their bundles.
	boot: z.string(),
	compileCache: z.string(),
	bundles: z.object({
		core: z.string(),
		"plugin-host": z.string(),
		kb: z.string(),
		// yaa-kb, which the user may install as a command.
		"yaa-kb": z.string(),
	}),
	// The command that starts yaa without a window: an AppImage's own file
	// or the installed program, and in development the app's bundle after
	// Electron's.
	app: z.array(z.string()).min(1),
	dev: z.boolean(),
});

export const SERVICE_START = "YAA_SERVICE_START";

// Whether the yaa-kb command is installed, where, and whether the shell
// finds it there.
export const kbCommandState = z.object({
	installed: z.boolean(),
	path: z.string(),
	onPath: z.boolean(),
});

// How the core runs, as the Background settings page shows it.
export const serviceState = z.object({
	pid: z.number().int(),
	kbCommand: kbCommandState,
});

// The core's socket, written to `service.json` in the data folder, which
// only the user can read: where it listens, the token every connection
// opens with, and its process.
export const serviceFile = z.object({
	socket: z.string(),
	token: z.string(),
	pid: z.number().int(),
});

export const SERVICE_FILE = "service.json";

// The first line of every connection to the core's socket: the token, and
// who connects. `app` is Electron main, which shows what only it can;
// `window` a page of the app, whose messages main carries; `kb` the
// yaa-kb command line, which makes the Knowledge section's requests; `mcp`
// yaa-kb's MCP server, which speaks MCP on the connection.
export const serviceHello = z.object({
	token: z.string(),
	role: z.enum(["app", "window", "kb", "mcp"]),
});

// App to core. `update` says how the app's own update stands, once the core
// is first told and on each change. `window-focus` says whether a window is
// in front, at start and on each change, and `notification-clicked` which
// worktree's notification was clicked. `picked` answers the core's `pick`
// with the same id: the paths chosen, none when the dialog was cancelled.
// `copied-files` answers `read-copied-files` with the same id: the paths of
// the files another app put on the clipboard, none when it holds no files.
// `sandbox` says whether the app runs inside Chromium's sandbox, once the
// core is first told. `log` forwards a line from main. `secret-ok` answers a
// `secret-decrypt` of a secret Electron's safeStorage kept before the core
// kept them in the keyring itself. `failed` answers any request with an id
// that main could not do, with why. `quit` asks the core to stop, as the app
// quits without the background setting.
export const toCoreMessage = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("log"), record: logRecord }),
	z.object({ kind: z.literal("update"), state: updateState }),
	z.object({ kind: z.literal("window-focus"), focused: z.boolean() }),
	z.object({ kind: z.literal("sandbox"), sandboxed: z.boolean() }),
	z.object({ kind: z.literal("open-link"), link: yaaLink }),
	z.object({
		kind: z.literal("picked"),
		id: z.number().int(),
		paths: z.array(z.string()),
	}),
	z.object({
		kind: z.literal("copied-files"),
		id: z.number().int(),
		paths: z.array(z.string()),
	}),
	z.object({
		kind: z.literal("secret-ok"),
		id: z.number().int(),
		value: z.string(),
	}),
	z.object({
		kind: z.literal("failed"),
		id: z.number().int(),
		error: z.string(),
	}),
	z.object({ kind: z.literal("quit") }),
]);

// What the system's picker chooses: one folder, the folder of a git
// repository to add as a project, or any number of files.
const pickTarget = z.enum(["folder", "repository", "files"]);

// Core to app. `pick` asks for the system's picker of a folder or of files,
// which only main can show. `check-for-update` and `install-update` ask main
// to look for a release and to restart into it. `reveal` has main show a
// path in the system's file manager: a folder opened, or with `open` false
// an item shown in its folder. `copy` has main put text on the clipboard,
// which web content has no permission to do, and `read-copied-files` asks
// main which files are on it. `notify` has main show a
// notification, replacing the worktree's last and flashing the window if
// `flash`, and `badge` set the app's badge to the count of worktrees waiting
// on you. `background` says, on connecting and on each change, whether the
// core runs on once the app quits. `quit` has the app quit, as the user
// quits yaa with its service.
export const fromCoreMessage = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("check-for-update") }),
	z.object({ kind: z.literal("install-update") }),
	z.object({
		kind: z.literal("pick"),
		id: z.number().int(),
		target: pickTarget,
	}),
	z.object({ kind: z.literal("copy"), text: z.string() }),
	z.object({ kind: z.literal("read-copied-files"), id: z.number().int() }),
	z.object({ kind: z.literal("notify"), notification, flash: z.boolean() }),
	z.object({ kind: z.literal("badge"), count: z.number().int().nonnegative() }),
	z.object({
		kind: z.literal("reveal"),
		path: z.string(),
		open: z.boolean(),
	}),
	z.object({
		kind: z.literal("secret-decrypt"),
		id: z.number().int(),
		cipher: z.string(),
	}),
	z.object({
		kind: z.literal("background"),
		keepRunning: z.boolean(),
		startAtLogin: z.boolean(),
	}),
	z.object({ kind: z.literal("quit") }),
]);

export type PickTarget = z.infer<typeof pickTarget>;
export type ServiceStart = z.infer<typeof serviceStart>;
export type ServiceFile = z.infer<typeof serviceFile>;
export type KbCommandState = z.infer<typeof kbCommandState>;
export type ServiceState = z.infer<typeof serviceState>;
export type ServiceHello = z.infer<typeof serviceHello>;
export type ToCoreMessage = z.infer<typeof toCoreMessage>;
export type FromCoreMessage = z.infer<typeof fromCoreMessage>;
export type ChildProcess = z.infer<typeof childProcess>;
