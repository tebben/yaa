import { type Client, createClient } from "@yaa/contracts/client";
import { CRASH_LIMIT, recordCrash } from "@yaa/contracts/crash-budget";
import { errorData, type Logger, type LogRecord } from "@yaa/contracts/log";
import {
	type PluginCoreProtocol,
	type PluginEvent,
	type PluginHostProtocol,
	pluginCoreProtocol,
	pluginHostChannels,
	pluginHostProtocol,
} from "@yaa/contracts/plugin-host-protocol";
import type { Port } from "@yaa/contracts/protocol";
import {
	type Caller,
	createServer,
	type Handlers,
} from "@yaa/contracts/server";

export type PluginHostClient = Client<PluginHostProtocol>;

export type PluginHostSupervisorOptions = {
	// Asks main to fork a host; its port arrives through `attach` with the
	// same id.
	requestHost(id: number): void;
	// Asks main to stop the running host, if any.
	stopHost(): void;
	// The host's log lines, for the core's log file.
	write(record: LogRecord): void;
	// An event a plugin's backend sends its UI.
	onEvent(event: PluginEvent): void;
	// Handles plugin-host requests into core (secrets, app storage, connectors).
	coreHandlers: Handlers<PluginCoreProtocol, [Caller]>;
	log: Logger;
	// The host went away. Whatever it had activated is gone with it.
	onLost(): void;
	now?: () => number;
};

// Decides when the plugin host runs (docs/spec/00-overview.md): it starts
// on first use, and after it crashes it starts again on the next use, until
// it crashes too often. An intentional restart (hot reload of a backend)
// resets the crash budget and starts fresh without counting as a crash
// (docs/decisions/0049-plugin-reload-restarts-the-host.md).
export const createPluginHostSupervisor = ({
	requestHost,
	stopHost,
	write,
	onEvent,
	coreHandlers,
	log,
	onLost,
	now = Date.now,
}: PluginHostSupervisorOptions) => {
	// The host being started or running. Requests made before its port
	// arrives wait in the client.
	let current: PluginHostClient | undefined;
	let currentPort: Port | undefined;
	// The latest request for a host; a port answering an earlier one, or a
	// host replaced since, is not the current host.
	let requested = 0;
	let crashes: number[] = [];
	let stopped = false;

	const coreServer = createServer(pluginCoreProtocol, coreHandlers, {
		onError: (error) =>
			log.error("plugin core request failed", errorData(error)),
	});

	const start = (): PluginHostClient => {
		const client = createClient(pluginHostProtocol);
		client.subscribe("log", write);
		client.subscribe("plugin.event", onEvent);
		current = client;
		log.info("starting the plugin host");
		requested += 1;
		requestHost(requested);
		return client;
	};

	// What was asked of a host that is gone gets no reply.
	const drop = () => {
		current?.close();
		current = undefined;
		currentPort = undefined;
	};

	const lost = () => {
		drop();
		const crash = recordCrash(crashes, now());
		crashes = crash.crashes;
		if (crash.exhausted) {
			stopped = true;
			log.error(
				`the plugin host stopped ${CRASH_LIMIT} times within a minute; not restarting it`,
			);
		} else {
			log.warn("the plugin host stopped");
		}
		onLost();
	};

	return {
		client(): PluginHostClient {
			if (stopped) {
				throw new Error(
					"The plugin host kept crashing and was stopped. Restart yaa to try again.",
				);
			}
			return current ?? start();
		},
		// Intentional restart for dev-mode backend reload: ignores the old
		// host's exit so it does not count as a crash, and clears any stopped
		// state so a fixed backend can run again.
		restart() {
			requested += 1;
			const port = currentPort;
			drop();
			crashes = [];
			stopped = false;
			port?.close();
			stopHost();
			onLost();
		},
		isRunning: () => current !== undefined,
		isStopped: () => stopped,
		// The port to the host main forked for request `id`.
		attach(port: Port, id: number) {
			if (current === undefined || id !== requested) {
				log.info("closing the port of a plugin host replaced meanwhile");
				port.close();
				return;
			}
			const { host: hostPort, core: corePort } = pluginHostChannels(port);
			currentPort = hostPort;
			current.attach(hostPort);
			coreServer.connect(corePort);
			hostPort.onClose(() => {
				if (requested === id) lost();
			});
		},
	};
};
