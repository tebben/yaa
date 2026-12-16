// Entry of the core, a service of its own (docs/decisions/0018-core-transport-messageport.md):
// the app starts it with the Electron program in Node mode, and it runs on
// without the app while the background setting says so. It serves the app,
// the app's windows and yaa-kb on a socket only this user can open, and
// forks the plugin host and the knowledge base itself.
import { type ChildProcess, fork, spawn } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { errorMessage } from "@yaa/contracts/errors";
import type { Notification } from "@yaa/contracts/notifications";
import {
	type ChildProcess as Child,
	type FromCoreMessage,
	type PickTarget,
	SERVICE_FILE,
	SERVICE_START,
	type ServiceHello,
	serviceFile,
	serviceHello,
	serviceStart,
	toCoreMessage,
} from "@yaa/contracts/process-control";
import type { Port } from "@yaa/contracts/protocol";
import { fromIpc, fromSocket } from "@yaa/contracts/service-port";
import { runningService } from "@yaa/service-client";
import { localSocketPath } from "./lib/local-socket.ts";
import { type Core, startCore } from "./lib/start-core.ts";
import { createOsKeyring } from "./lib/storage/os-keyring.ts";

// How long the core waits, with no app, window or yaa-kb connected and the
// background setting off, before it stops: long enough for a window to
// reload, or the app that started it to connect.
const IDLE_MS = 15_000;
// No greeting is this long.
const MAX_HELLO = 2_000;

const options = serviceStart.parse(
	JSON.parse(process.env[SERVICE_START] ?? "null"),
);
// Neither goes to what the core starts: an agent that starts an Electron app
// would start it in Node mode. The children get the mode back.
delete process.env[SERVICE_START];
delete process.env["ELECTRON_RUN_AS_NODE"];
const servicePath = join(options.dataDir, SERVICE_FILE);

// A core already serving this data folder answers on its socket: this one
// is not needed.
if ((await runningService(options.dataDir)) !== undefined) process.exit(0);

// The socket's own folder, which only this user can enter: a socket's path
// has room for about 100 characters, which a data folder can exceed.
const socketDir = mkdtempSync(
	join(process.env["XDG_RUNTIME_DIR"] ?? tmpdir(), "yaa-"),
);
const socketPath = localSocketPath(socketDir, "core.sock");
const token = randomBytes(24).toString("hex");

type App = { send(message: FromCoreMessage): void };
const apps = new Set<App>();
let connections = 0;
let keepRunning = false;
let startAtLogin = false;
let idle: NodeJS.Timeout | undefined;
let core: Core | undefined;

const toApps = (message: FromCoreMessage) => {
	for (const app of apps) app.send(message);
};
const anApp = (): App | undefined => [...apps].at(-1);

// Stops once nothing is connected, unless the setting keeps it running.
const checkIdle = (wait = IDLE_MS) => {
	clearTimeout(idle);
	if (connections > 0 || keepRunning) return;
	idle = setTimeout(() => {
		core?.log({
			at: Date.now(),
			level: "info",
			source: "core",
			message: "nothing is connected and nothing keeps the core running",
		});
		process.exit(0);
	}, wait);
};

const replies = new Map<
	number,
	{ resolve(value: string[] | string): void; reject(error: Error): void }
>();
let nextReply = 0;
const askApp = <T extends string[] | string>(
	message: (id: number) => FromCoreMessage,
	without: string,
) =>
	new Promise<T>((resolve, reject) => {
		const app = anApp();
		if (app === undefined) {
			reject(new Error(without));
			return;
		}
		const id = nextReply++;
		replies.set(id, {
			resolve: (value) => resolve(value as T),
			reject,
		});
		app.send(message(id));
	});

// With no app to show it, a notification goes to the desktop's own
// notifier, where there is one; clicking it opens nothing. The title and
// body are arguments, never part of a script.
const NOTIFIERS: Partial<
	Record<
		NodeJS.Platform,
		(title: string, body: string) => { program: string; args: string[] }
	>
> = {
	linux: (title, body) => ({
		program: "notify-send",
		args: ["--app-name=yaa", title, body],
	}),
	darwin: (title, body) => ({
		program: "osascript",
		args: [
			"-e",
			"on run argv",
			"-e",
			"display notification (item 2 of argv) with title (item 1 of argv)",
			"-e",
			"end run",
			title,
			body,
		],
	}),
};
const notifyWithoutApp = (notification: Notification) => {
	const command = NOTIFIERS[process.platform]?.(
		notification.title,
		notification.body ?? "",
	);
	if (command === undefined) return;
	const shown = spawn(command.program, command.args, {
		stdio: "ignore",
		windowsHide: true,
	});
	shown.on("error", () => undefined);
};

// The plugin host and the knowledge base, forked on the core's request
// through `boot`, which keeps their compiled code between starts.
const children = new Map<Child, ChildProcess>();
const stopChild = (child: Child) => {
	children.get(child)?.kill();
	children.delete(child);
};
const requestChild = (child: Child, id: number) => {
	stopChild(child);
	const forked = fork(
		options.boot,
		[options.compileCache, options.bundles[child]],
		{
			stdio: ["ignore", "inherit", "inherit", "ipc"],
			env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
		},
	);
	children.set(child, forked);
	forked.on("exit", (code) => {
		if (children.get(child) === forked) children.delete(child);
		core?.log({
			at: Date.now(),
			level: code === 0 ? "info" : "error",
			source: "core",
			message: `${child} exited`,
			data: { code },
		});
	});
	forked.once("spawn", () => core?.attachChild(child, fromIpc(forked), id));
};

const keyring = createOsKeyring(basename(options.dataDir));

core = startCore({
	dataDir: options.dataDir,
	logDir: options.logDir,
	pluginsDir: options.pluginsDir,
	devPluginsDir: options.devPluginsDir,
	userPluginsDir: options.userPluginsDir,
	pluginBuild: options.pluginBuild,
	mcpBridge: options.mcpBridge,
	ripgrepPath: options.ripgrepPath,
	vecExtension: options.vecExtension,
	dev: options.dev,
	kbCommand: { bundle: options.bundles["yaa-kb"], app: options.app },
	requestChild,
	stopChild,
	pick: (target: PickTarget) =>
		askApp<string[]>(
			(id) => ({ kind: "pick", id, target }),
			"Open yaa to pick files",
		),
	reveal: (path, open) => toApps({ kind: "reveal", path, open }),
	copy: (text) => toApps({ kind: "copy", text }),
	copiedFiles: () =>
		askApp<string[]>(
			(id) => ({ kind: "read-copied-files", id }),
			"Open yaa to paste files",
		),
	notify: (notification, flash) => {
		if (anApp() === undefined) notifyWithoutApp(notification);
		else toApps({ kind: "notify", notification, flash });
	},
	badge: (count) => toApps({ kind: "badge", count }),
	keyring,
	legacySecret: (cipher) =>
		askApp<string>(
			(id) => ({ kind: "secret-decrypt", id, cipher }),
			"This secret was kept by an older yaa: open yaa once to move it to the keyring",
		),
	checkForUpdate: () => toApps({ kind: "check-for-update" }),
	installUpdate: () => toApps({ kind: "install-update" }),
	// Starting at login keeps it running too.
	background: (keep, login) => {
		keepRunning = keep || login;
		startAtLogin = login;
		toApps({ kind: "background", keepRunning, startAtLogin });
		checkIdle();
	},
	quit: () => {
		toApps({ kind: "quit" });
		// Once the apps have the message.
		setTimeout(() => process.exit(0), 200);
	},
});

// Electron main: the control messages, and what only it can show.
const serveApp = (port: Port) => {
	const app: App = { send: (message) => port.postMessage(message) };
	apps.add(app);
	app.send({ kind: "background", keepRunning, startAtLogin });
	port.onClose(() => {
		apps.delete(app);
		// A development core ends with the app that started it, which dev
		// mode restarts after each build.
		if (options.dev && apps.size === 0) process.exit(0);
	});
	port.onMessage((raw) => {
		const message = toCoreMessage.parse(raw);
		switch (message.kind) {
			case "log":
				core?.log(message.record);
				return;
			case "update":
				core?.reportUpdate(message.state);
				return;
			case "window-focus":
				core?.windowFocus(message.focused);
				return;
			case "sandbox":
				core?.appSandbox(message.sandboxed);
				return;
			case "open-link":
				core?.openLink(message.link);
				return;
			case "picked":
			case "copied-files":
				replies.get(message.id)?.resolve(message.paths);
				replies.delete(message.id);
				return;
			case "secret-ok":
				replies.get(message.id)?.resolve(message.value);
				replies.delete(message.id);
				return;
			case "failed":
				replies.get(message.id)?.reject(new Error(message.error));
				replies.delete(message.id);
				return;
			case "quit":
				process.exit(0);
		}
	});
};

const serve = (hello: ServiceHello, port: Port) => {
	connections += 1;
	clearTimeout(idle);
	port.onClose(() => {
		connections -= 1;
		checkIdle();
	});
	switch (hello.role) {
		case "app":
			serveApp(port);
			return;
		case "window":
			core?.connect(port);
			return;
		case "kb":
			core?.connectKb(port);
			return;
		case "mcp":
			throw new Error("An MCP client is served on its socket");
	}
};

// `yaa-kb mcp`: MCP over the connection itself, for clients outside yaa.
const serveMcp = (socket: Socket, rest: string) => {
	connections += 1;
	clearTimeout(idle);
	socket.on("close", () => {
		connections -= 1;
		checkIdle();
	});
	socket.pause();
	if (rest.length > 0) socket.unshift(Buffer.from(rest));
	core
		?.kbMcp()
		.connect(new StdioServerTransport(socket, socket))
		.then(() => socket.resume())
		.catch(() => socket.destroy());
};

const expected = Buffer.from(token);
// The first line is the greeting with the token; what follows is the
// role's messages.
const accept = (socket: Socket) => {
	let received = "";
	const greet = (chunk: Buffer) => {
		received += chunk.toString();
		const end = received.indexOf("\n");
		if (end === -1) {
			if (received.length > MAX_HELLO) socket.destroy();
			return;
		}
		socket.off("data", greet);
		const parsed = serviceHello.safeParse(
			(() => {
				try {
					return JSON.parse(received.slice(0, end));
				} catch {
					return null;
				}
			})(),
		);
		const given = Buffer.from(parsed.success ? parsed.data.token : "");
		if (
			!parsed.success ||
			given.length !== expected.length ||
			!timingSafeEqual(given, expected)
		) {
			socket.destroy();
			return;
		}
		const rest = received.slice(end + 1);
		if (parsed.data.role === "mcp") serveMcp(socket, rest);
		else serve(parsed.data, fromSocket(socket, rest));
	};
	socket.on("data", greet);
	socket.on("error", () => socket.destroy());
};

const listener = createServer(accept);
listener.on("error", (error) => {
	core?.log({
		at: Date.now(),
		level: "error",
		source: "core",
		message: `the core's socket failed: ${errorMessage(error)}`,
	});
	process.exit(1);
});
listener.listen(socketPath, () => {
	writeFileSync(
		servicePath,
		JSON.stringify(
			serviceFile.parse({ socket: socketPath, token, pid: process.pid }),
		),
		{ mode: 0o600 },
	);
	checkIdle();
});
// One listener for all of it, beside core's own many.
process.setMaxListeners(process.getMaxListeners() + 1);
process.on("exit", () => {
	for (const child of children.keys()) stopChild(child);
	listener.close();
	rmSync(socketDir, { recursive: true, force: true });
	try {
		const written = serviceFile.parse(
			JSON.parse(readFileSync(servicePath, "utf8")),
		);
		if (written.pid === process.pid) rmSync(servicePath, { force: true });
	} catch {
		// Another core's, or none.
	}
});
