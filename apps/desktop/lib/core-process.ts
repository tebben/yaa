import type { LogRecord } from "@yaa/contracts/log";
import {
	fromCoreMessage,
	type PickTarget,
	type ToCoreMessage,
} from "@yaa/contracts/process-control";
import {
	type MessagePortMain,
	type UtilityProcess,
	utilityProcess,
} from "electron";

export type CoreProcess = {
	// Hands the core one end of a new channel; it serves the protocol on it.
	connect(port: MessagePortMain): void;
	// Hands the core its end of the channel to a new plugin host.
	connectPluginHost(port: MessagePortMain): void;
	// A line main logs; it reaches the core once it is ready.
	log(record: LogRecord): void;
	// Called after the core exited and a new one was forked, so every open
	// page can be given a port to it.
	onRestart(listener: () => void): void;
	stop(): void;
};

type StartOptions = {
	entry: string;
	start: Extract<ToCoreMessage, { kind: "start" }>;
	// The environment the core runs in, and so everything it starts.
	environment: Promise<NodeJS.ProcessEnv>;
	// The core exited before it was ready. Forking it again would fail the
	// same way, so this ends the restarts.
	onStartupFailure(code: number): void;
	// The core asked for a plugin host.
	onStartPluginHost(): void;
	// The core asked for the system's picker: the paths chosen, none when
	// cancelled.
	onPick(target: PickTarget): Promise<string[]>;
};

// Forks the core and forks it again whenever it exits. Main stays out of the
// data path: it only passes ports along.
export const startCoreProcess = ({
	entry,
	start,
	environment,
	onStartupFailure,
	onStartPluginHost,
	onPick,
}: StartOptions): CoreProcess => {
	// Undefined until the environment is known.
	let child: UtilityProcess | undefined;
	let ready = false;
	let stopping = false;
	// Messages wait for the core to be ready; `start` goes first, on spawn.
	let waiting: { message: ToCoreMessage; port?: MessagePortMain }[] = [];
	const restartListeners = new Set<() => void>();

	const send = (message: ToCoreMessage, port?: MessagePortMain) => {
		if (!ready)
			waiting.push(port === undefined ? { message } : { message, port });
		else child?.postMessage(message, port === undefined ? [] : [port]);
	};

	const fork = (env: NodeJS.ProcessEnv) => {
		const forked = utilityProcess.fork(entry, [], {
			serviceName: "yaa-core",
			stdio: "inherit",
			env,
		});
		child = forked;
		forked.once("spawn", () => forked.postMessage(start));
		forked.on("message", (raw) => {
			const message = fromCoreMessage.parse(raw);
			switch (message.kind) {
				case "ready":
					ready = true;
					for (const { message, port } of waiting.splice(0)) {
						send(message, port);
					}
					return;
				case "start-plugin-host":
					onStartPluginHost();
					return;
				case "pick":
					void onPick(message.target).then((paths) =>
						send({ kind: "picked", id: message.id, paths }),
					);
					return;
			}
		});
		forked.on("exit", (code) => {
			if (stopping) return;
			if (!ready) {
				stopping = true;
				onStartupFailure(code);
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
		connectPluginHost(port) {
			send({ kind: "plugin-host" }, port);
		},
		log(record) {
			send({ kind: "log", record });
		},
		onRestart(listener) {
			restartListeners.add(listener);
		},
		stop() {
			stopping = true;
			child?.kill();
		},
	};
};
