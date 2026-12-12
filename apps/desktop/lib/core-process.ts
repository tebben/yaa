import type { KeyringStatus } from "@yaa/contracts/connectors";
import { CRASH_LIMIT, recordCrash } from "@yaa/contracts/crash-budget";
import { errorMessage } from "@yaa/contracts/errors";
import type { LogRecord } from "@yaa/contracts/log";
import type { Notification } from "@yaa/contracts/notifications";
import {
	type ChildProcess,
	fromCoreMessage,
	type PickTarget,
	type ToCoreMessage,
} from "@yaa/contracts/process-control";
import type { UpdateState } from "@yaa/contracts/updates";
import type { MessagePortMain, UtilityProcess } from "electron";
import type { ForkNode } from "./fork-node.ts";

export type CoreProcess = {
	// Hands the core one end of a new channel; it serves the protocol on it.
	connect(port: MessagePortMain): void;
	// Hands the core its end of the channel to the child it asked for with
	// `id`.
	connectChild(child: ChildProcess, port: MessagePortMain, id: number): void;
	// How the app's own update stands; it reaches the core once it is ready.
	update(state: UpdateState): void;
	// A line main logs; it reaches the core once it is ready.
	log(record: LogRecord): void;
	// Whether the window is in front; it reaches the core once it is ready.
	windowFocus(focused: boolean): void;
	// A worktree's notification was clicked.
	notificationClicked(worktree: string): void;
	// Called after the core exited and a new one was forked, so every open
	// page can be given a port to it.
	onRestart(listener: () => void): void;
	// Ends the core; settles once it has exited, which ends the programs it
	// started, or after STOP_WAIT_MS.
	stop(): Promise<void>;
};

// How long quitting waits for the core to end what it started.
const STOP_WAIT_MS = 5000;

type StartOptions = {
	entry: string;
	forkNode: ForkNode;
	start: Extract<ToCoreMessage, { kind: "start" }>;
	// The environment the core runs in, and so everything it starts.
	environment: Promise<NodeJS.ProcessEnv>;
	// The core exited before it was ready, or crashed too often since. Forking
	// it again would fail the same way, so this ends the restarts; `why` is a
	// sentence on what happened.
	onFailure(why: string): void;
	// The core asked for a child process, or to stop the running one.
	onStartChild(child: ChildProcess, id: number): void;
	onStopChild(child: ChildProcess): void;
	// The core asked for the system's picker: the paths chosen, none when
	// cancelled.
	onPick(target: PickTarget): Promise<string[]>;
	// The core asked to show a path in the system's file manager.
	onReveal(path: string, open: boolean): void;
	// The core asked to put text on the clipboard.
	onCopy(text: string): void;
	// The core asked to show a notification, flashing the window or not, or
	// to set the app's badge.
	onNotify(notification: Notification, flash: boolean): void;
	onBadge(count: number): void;
	// The core asked main to check or use the OS keyring.
	onSecretStatus(): Promise<KeyringStatus>;
	onSecretEncrypt(plain: string): Promise<string>;
	onSecretDecrypt(cipher: string): Promise<string>;
	// The core asked to look for a release of the app, or to install it.
	onUpdateCheck(): void;
	onUpdateInstall(): void;
};

// Forks the core and forks it again whenever it exits. Main stays out of the
// data path: it only passes ports along.
export const startCoreProcess = ({
	entry,
	forkNode,
	start,
	environment,
	onFailure,
	onStartChild,
	onStopChild,
	onPick,
	onReveal,
	onCopy,
	onNotify,
	onBadge,
	onSecretStatus,
	onSecretEncrypt,
	onSecretDecrypt,
	onUpdateCheck,
	onUpdateInstall,
}: StartOptions): CoreProcess => {
	// Undefined until the environment is known.
	let child: UtilityProcess | undefined;
	let ready = false;
	let stopping = false;
	// When the core exited after it was ready, within the crash window.
	let crashes: number[] = [];
	// Messages wait for the core to be ready; `start` goes first, on spawn.
	let waiting: { message: ToCoreMessage; port?: MessagePortMain }[] = [];
	const restartListeners = new Set<() => void>();

	const send = (message: ToCoreMessage, port?: MessagePortMain) => {
		if (!ready)
			waiting.push(port === undefined ? { message } : { message, port });
		else child?.postMessage(message, port === undefined ? [] : [port]);
	};

	const fork = (env: NodeJS.ProcessEnv) => {
		const forked = forkNode(entry, "yaa-core", env);
		child = forked;
		forked.once("spawn", () => forked.postMessage(start));
		// An answer to what this core asked: one for a core that has exited
		// since must not reach the next, which numbers its asks from 0 again.
		const answer = (reply: ToCoreMessage) => {
			if (child === forked) send(reply);
		};
		forked.on("message", (raw) => {
			const message = fromCoreMessage.parse(raw);
			switch (message.kind) {
				case "ready":
					ready = true;
					for (const { message, port } of waiting.splice(0)) {
						send(message, port);
					}
					return;
				case "start-child":
					onStartChild(message.child, message.id);
					return;
				case "stop-child":
					onStopChild(message.child);
					return;
				case "check-for-update":
					onUpdateCheck();
					return;
				case "install-update":
					onUpdateInstall();
					return;
				case "pick":
					void onPick(message.target).then((paths) =>
						answer({ kind: "picked", id: message.id, paths }),
					);
					return;
				case "copy":
					onCopy(message.text);
					return;
				case "notify":
					onNotify(message.notification, message.flash);
					return;
				case "badge":
					onBadge(message.count);
					return;
				case "reveal":
					onReveal(message.path, message.open);
					return;
				case "secret-status":
					void onSecretStatus().then(
						({ available, backend }) =>
							answer({
								kind: "secret-status-result",
								id: message.id,
								available,
								backend,
							}),
						() =>
							answer({
								kind: "secret-status-result",
								id: message.id,
								available: false,
								backend: "unknown",
							}),
					);
					return;
				case "secret-encrypt":
					void onSecretEncrypt(message.plain).then(
						(value) => answer({ kind: "secret-ok", id: message.id, value }),
						(error: unknown) =>
							answer({
								kind: "secret-error",
								id: message.id,
								error: errorMessage(error),
							}),
					);
					return;
				case "secret-decrypt":
					void onSecretDecrypt(message.cipher).then(
						(value) => answer({ kind: "secret-ok", id: message.id, value }),
						(error: unknown) =>
							answer({
								kind: "secret-error",
								id: message.id,
								error: errorMessage(error),
							}),
					);
					return;
			}
		});
		forked.on("exit", (code) => {
			if (stopping) return;
			if (!ready) {
				stopping = true;
				onFailure(`The core process exited during startup (code ${code}).`);
				return;
			}
			const crash = recordCrash(crashes, Date.now());
			crashes = crash.crashes;
			if (crash.exhausted) {
				stopping = true;
				onFailure(
					`The core process stopped ${CRASH_LIMIT} times within a minute (last code ${code}).`,
				);
				return;
			}
			ready = false;
			// Ports meant for the dead core are useless; pages get new ones.
			for (const { port } of waiting) port?.close();
			waiting = waiting.filter(({ port }) => port === undefined);
			// Logged through the next core, which flushes it once ready.
			send({
				kind: "log",
				record: {
					at: Date.now(),
					level: "error",
					source: "main",
					message: "core exited, restarting",
					data: { code },
				},
			});
			fork(env);
			for (const listener of restartListeners) listener();
		});
	};

	void environment.then((env) => {
		if (!stopping) fork(env);
	});

	return {
		connect(port) {
			send({ kind: "connect" }, port);
		},
		connectChild(child, port, id) {
			send({ kind: "child", child, id }, port);
		},
		update(state) {
			send({ kind: "update", state });
		},
		log(record) {
			send({ kind: "log", record });
		},
		windowFocus(focused) {
			send({ kind: "window-focus", focused });
		},
		notificationClicked(worktree) {
			send({ kind: "notification-clicked", worktree });
		},
		onRestart(listener) {
			restartListeners.add(listener);
		},
		stop() {
			stopping = true;
			const running = child;
			if (running?.pid === undefined) return Promise.resolve();
			return new Promise<void>((resolve) => {
				const waited = setTimeout(resolve, STOP_WAIT_MS);
				running.once("exit", () => {
					clearTimeout(waited);
					resolve();
				});
				running.kill();
			});
		},
	};
};
