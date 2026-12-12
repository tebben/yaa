import { errorData, type Logger, type LogRecord } from "@yaa/contracts/log";
import {
	type PluginCoreProtocol,
	type PluginEvent,
	pluginCoreProtocol,
	pluginHostChannels,
	pluginHostProtocol,
} from "@yaa/contracts/plugin-host-protocol";
import {
	type Caller,
	createServer,
	type Handlers,
} from "@yaa/contracts/server";
import { createChildSupervisor } from "../child-supervisor.ts";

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

// The plugin host as a supervised child. Its port also carries the host's
// requests into core, served here. A hot reload of a backend restarts it
// (docs/decisions/0049-plugin-reload-restarts-the-host.md).
export const createPluginHostSupervisor = ({
	requestHost,
	stopHost,
	write,
	onEvent,
	coreHandlers,
	log,
	onLost,
	now,
}: PluginHostSupervisorOptions) => {
	const coreServer = createServer(pluginCoreProtocol, coreHandlers, {
		onError: (error) =>
			log.error("plugin core request failed", errorData(error)),
	});
	return createChildSupervisor({
		name: "plugin host",
		protocol: pluginHostProtocol,
		request: requestHost,
		stop: stopHost,
		setup: (client) => {
			client.subscribe("log", write);
			client.subscribe("plugin.event", onEvent);
		},
		connect: (port) => {
			const { host, core } = pluginHostChannels(port);
			coreServer.connect(core);
			return host;
		},
		log,
		onLost,
		...(now === undefined ? {} : { now }),
	});
};
