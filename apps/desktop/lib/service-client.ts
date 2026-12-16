import { type ChildProcess, spawn } from "node:child_process";
import { CRASH_LIMIT, recordCrash } from "@yaa/contracts/crash-budget";
import { errorMessage } from "@yaa/contracts/errors";
import type { LogRecord } from "@yaa/contracts/log";
import type { Notification } from "@yaa/contracts/notifications";
import {
	fromCoreMessage,
	type PickTarget,
	SERVICE_START,
	type ServiceFile,
	type ServiceStart,
	type ToCoreMessage,
} from "@yaa/contracts/process-control";
import type { Port } from "@yaa/contracts/protocol";
import type { UpdateState } from "@yaa/contracts/updates";
import {
	openConnection,
	runningService,
	waitForService,
} from "@yaa/service-client";
import type { MessagePortMain } from "electron";

// How long a start waits for the core it started to listen.
const START_WAIT_MS = 30_000;

export type ServiceLaunch = {
	start: ServiceStart;
	environment: Promise<NodeJS.ProcessEnv>;
	// A development core prints its log, and ends with the app.
	dev: boolean;
};

// The core serving the data folder: the one running, else one started now
// with the Electron program in Node mode (docs/decisions/0018-core-transport-messageport.md).
// It runs apart from the app, which may quit while it runs on; a
// development core is the app's child.
export const ensureService = async ({
	start,
	environment,
	dev,
}: ServiceLaunch): Promise<{ service: ServiceFile; child?: ChildProcess }> => {
	const found = await runningService(start.dataDir);
	if (found !== undefined) return { service: found };
	const env = await environment;
	const child = spawn(
		process.execPath,
		[start.boot, start.compileCache, start.bundles.core],
		{
			env: {
				...env,
				ELECTRON_RUN_AS_NODE: "1",
				[SERVICE_START]: JSON.stringify(start),
			},
			detached: !dev,
			windowsHide: true,
			stdio: dev ? "inherit" : "ignore",
		},
	);
	if (!dev) child.unref();
	let exited: number | null | undefined;
	child.once("exit", (code) => {
		exited = code;
	});
	const started = await waitForService(
		start.dataDir,
		START_WAIT_MS,
		() => exited !== undefined,
	);
	// One that exited may have lost the race to another start, whose core
	// serves.
	if (started !== undefined) {
		return exited === undefined
			? { service: started, child }
			: { service: started };
	}
	throw new Error(
		exited === undefined
			? "The core did not start within 30 seconds"
			: `The core exited as it started (code ${exited})`,
	);
};

type ClientOptions = ServiceLaunch & {
	onFailure(why: string): void;
	onPick(target: PickTarget): Promise<string[]>;
	onReveal(path: string, open: boolean): void;
	onCopy(text: string): void;
	onCopiedFiles(): Promise<string[]>;
	onNotify(notification: Notification, flash: boolean): void;
	onBadge(count: number): void;
	onSecretDecrypt(cipher: string): Promise<string>;
	onUpdateCheck(): void;
	onUpdateInstall(): void;
	onBackground(keepRunning: boolean, startAtLogin: boolean): void;
	onQuit(): void;
};

export type ServiceClient = {
	// Carries a window's port to the core and back.
	connect(port: MessagePortMain): void;
	update(state: UpdateState): void;
	log(record: LogRecord): void;
	windowFocus(focused: boolean): void;
	// Whether the app runs inside Chromium's sandbox.
	sandbox(sandboxed: boolean): void;
	// Has the window open a link: a notification's, or one the OS handed yaa.
	openLink(link: string): void;
	// A new core is serving: windows need new ports.
	onRestart(listener: () => void): void;
	// The app quits: the core stops with it unless it runs in the background.
	quit(stopCore: boolean): Promise<void>;
};

// The app's side of the core: the control connection, which says what only
// the app can show and do, and one connection per window, whose messages
// main carries. A core that goes away is started again, until it fails too
// often.
export const connectService = (options: ClientOptions): ServiceClient => {
	let control: Port | undefined;
	let service: ServiceFile | undefined;
	let dev: ChildProcess | undefined;
	let quitting = false;
	let crashes: number[] = [];
	const waiting: ToCoreMessage[] = [];
	const restartListeners = new Set<() => void>();
	// A window's port, and its connection to the core once open; what the
	// window sends before then waits.
	type Linked = {
		port: MessagePortMain;
		link: Port | undefined;
		early: unknown[];
	};
	const windows = new Set<Linked>();

	const send = (message: ToCoreMessage) => {
		if (control === undefined) waiting.push(message);
		else control.postMessage(message);
	};

	const answer = <T>(
		reply: Promise<T>,
		ok: (value: T) => ToCoreMessage,
		failed: (error: string) => ToCoreMessage,
	) => {
		reply.then(
			(value) => send(ok(value)),
			(error: unknown) => send(failed(errorMessage(error))),
		);
	};

	const handle = (raw: unknown) => {
		const message = fromCoreMessage.parse(raw);
		switch (message.kind) {
			case "check-for-update":
				options.onUpdateCheck();
				return;
			case "install-update":
				options.onUpdateInstall();
				return;
			case "pick":
				void options
					.onPick(message.target)
					.then((paths) => send({ kind: "picked", id: message.id, paths }));
				return;
			case "copy":
				options.onCopy(message.text);
				return;
			case "read-copied-files":
				answer(
					options.onCopiedFiles(),
					(paths) => ({ kind: "copied-files", id: message.id, paths }),
					(error) => ({ kind: "failed", id: message.id, error }),
				);
				return;
			case "notify":
				options.onNotify(message.notification, message.flash);
				return;
			case "badge":
				options.onBadge(message.count);
				return;
			case "reveal":
				options.onReveal(message.path, message.open);
				return;
			case "secret-decrypt":
				answer(
					options.onSecretDecrypt(message.cipher),
					(value) => ({ kind: "secret-ok", id: message.id, value }),
					(error) => ({ kind: "failed", id: message.id, error }),
				);
				return;
			case "background":
				options.onBackground(message.keepRunning, message.startAtLogin);
				return;
			case "quit":
				quitting = true;
				options.onQuit();
				return;
		}
	};

	const link = async (entry: Linked) => {
		if (service === undefined) return;
		const port = await openConnection(service, "window");
		entry.link = port;
		port.onMessage((message) => entry.port.postMessage(message));
		for (const message of entry.early.splice(0)) port.postMessage(message);
		port.onClose(() => {
			if (entry.link === port) entry.link = undefined;
		});
	};

	const attach = async () => {
		const started = await ensureService(options);
		service = started.service;
		dev = started.child ?? dev;
		const port = await openConnection(service, "app");
		control = port;
		port.onMessage(handle);
		port.onClose(() => {
			if (control !== port) return;
			control = undefined;
			if (quitting) return;
			const crash = recordCrash(crashes, Date.now());
			crashes = crash.crashes;
			if (crash.exhausted) {
				options.onFailure(
					`The core stopped ${CRASH_LIMIT} times within a minute.`,
				);
				return;
			}
			reattach();
		});
		for (const message of waiting.splice(0)) port.postMessage(message);
	};

	// The windows' ports were for the core that went; main gives them new
	// ones once a core serves again.
	const reattach = () => {
		for (const entry of windows) entry.port.close();
		windows.clear();
		attached = attach();
		attached.then(
			() => {
				for (const listener of restartListeners) listener();
			},
			(error: unknown) => options.onFailure(errorMessage(error)),
		);
	};

	let attached = attach();
	attached.catch((error: unknown) => options.onFailure(errorMessage(error)));

	return {
		connect(port) {
			const entry: Linked = { port, link: undefined, early: [] };
			windows.add(entry);
			port.on("message", (event) => {
				if (entry.link === undefined) entry.early.push(event.data);
				else entry.link.postMessage(event.data);
			});
			port.on("close", () => {
				windows.delete(entry);
				entry.link?.close();
			});
			port.start();
			attached
				.then(() => link(entry))
				.catch((error: unknown) =>
					send({
						kind: "log",
						record: {
							at: Date.now(),
							level: "error",
							source: "main",
							message: `a window could not reach the core: ${errorMessage(error)}`,
						},
					}),
				);
		},
		update: (state) => send({ kind: "update", state }),
		log: (record) => send({ kind: "log", record }),
		windowFocus: (focused) => send({ kind: "window-focus", focused }),
		sandbox: (sandboxed) => send({ kind: "sandbox", sandboxed }),
		openLink: (link) => send({ kind: "open-link", link }),
		onRestart(listener) {
			restartListeners.add(listener);
		},
		async quit(stopCore) {
			quitting = true;
			if (stopCore) send({ kind: "quit" });
			control?.close();
			// A development core is the app's own child: it ends with it.
			if (dev !== undefined && dev.exitCode === null) {
				await new Promise<void>((resolve) => {
					const waited = setTimeout(resolve, 5000);
					dev?.once("exit", () => {
						clearTimeout(waited);
						resolve();
					});
					if (!stopCore) dev?.kill();
				});
			}
		},
	};
};
