import * as z from "zod";
import { logRecord } from "./log.ts";
import { notification } from "./notifications.ts";
import { updateState } from "./updates.ts";

// Messages between Electron main and the processes it forks.
// They stay outside the core protocol: main only forks processes and hands
// out ports (docs/decisions/0018-core-transport-messageport.md).

// What core builds plugins with: the watcher module, the folder of modules
// a plugin may import, and esbuild's program where esbuild cannot find it
// itself, as in a packaged app.
const pluginBuild = z.object({
	watcher: z.string(),
	modulesDir: z.string(),
	esbuildBinary: z.string().optional(),
});

export type PluginBuild = z.infer<typeof pluginBuild>;

// The processes main forks at the core's request, beside the core itself
// (docs/spec/00-overview.md).
export const childProcess = z.enum(["plugin-host", "kb"]);

// Main to core. `start` comes first and says where the core keeps its data
// and finds the plugins, what builds them and ripgrep; the core answers
// `ready` once its database is open. A `connect` message carries one MessagePort: a new client.
// `child` carries the port to a child process main forked on the core's
// request, with that request's id. `log` forwards a line from main. `picked` answers the core's
// `pick` with the same id: the paths chosen, none when the dialog was
// cancelled. `update` says how the app's own update stands, once the core is
// first told and on each change. `window-focus` says whether the window is
// in front, at start and on each change, and `notification-clicked` which
// worktree's notification was clicked.
export const toCoreMessage = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("start"),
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
		dev: z.boolean(),
	}),
	z.object({ kind: z.literal("connect") }),
	z.object({
		kind: z.literal("child"),
		child: childProcess,
		id: z.number().int(),
	}),
	z.object({ kind: z.literal("log"), record: logRecord }),
	z.object({ kind: z.literal("update"), state: updateState }),
	z.object({ kind: z.literal("window-focus"), focused: z.boolean() }),
	z.object({
		kind: z.literal("notification-clicked"),
		worktree: z.string(),
	}),
	z.object({
		kind: z.literal("picked"),
		id: z.number().int(),
		paths: z.array(z.string()),
	}),
	z.object({
		kind: z.literal("secret-status-result"),
		id: z.number().int(),
		available: z.boolean(),
		backend: z.string(),
	}),
	z.object({
		kind: z.literal("secret-ok"),
		id: z.number().int(),
		value: z.string(),
	}),
	z.object({
		kind: z.literal("secret-error"),
		id: z.number().int(),
		error: z.string(),
	}),
]);

// Core to main. The core's supervisors decide when a child process starts
// and restarts; `start-child` asks main to fork a new one, replacing any of
// that child still running, and its id comes back with the child's port, so
// a port from a child replaced meanwhile is known. `pick` asks main for the system's picker of a
// folder or of files, which only main can show. `check-for-update` and
// `install-update` ask main to look for a release and to restart into it.
// `reveal` has main show a path in the system's file manager: a folder
// opened, or with `open` false an item shown in its folder. `copy` has main
// put text on the clipboard, which web content has no permission to do.
// `notify` has main show a notification, replacing the worktree's last and
// flashing the window if `flash`, and
// `badge` set the app's badge to the count of worktrees waiting on you.
// What the system's picker chooses: one folder, or any number of files.
const pickTarget = z.enum(["folder", "files"]);

export const fromCoreMessage = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("ready") }),
	z.object({
		kind: z.literal("start-child"),
		child: childProcess,
		id: z.number().int(),
	}),
	z.object({ kind: z.literal("stop-child"), child: childProcess }),
	z.object({ kind: z.literal("check-for-update") }),
	z.object({ kind: z.literal("install-update") }),
	z.object({
		kind: z.literal("pick"),
		id: z.number().int(),
		target: pickTarget,
	}),
	z.object({ kind: z.literal("copy"), text: z.string() }),
	z.object({ kind: z.literal("notify"), notification, flash: z.boolean() }),
	z.object({ kind: z.literal("badge"), count: z.number().int().nonnegative() }),
	z.object({
		kind: z.literal("reveal"),
		path: z.string(),
		open: z.boolean(),
	}),
	z.object({
		kind: z.literal("secret-status"),
		id: z.number().int(),
	}),
	z.object({
		kind: z.literal("secret-encrypt"),
		id: z.number().int(),
		plain: z.string(),
	}),
	z.object({
		kind: z.literal("secret-decrypt"),
		id: z.number().int(),
		cipher: z.string(),
	}),
]);

// Main to a child process: the one message, carrying its port to the core.
export const toChildMessage = z.object({ kind: z.literal("connect") });

export type PickTarget = z.infer<typeof pickTarget>;
export type ToCoreMessage = z.infer<typeof toCoreMessage>;
export type FromCoreMessage = z.infer<typeof fromCoreMessage>;
export type ToChildMessage = z.infer<typeof toChildMessage>;
export type ChildProcess = z.infer<typeof childProcess>;
