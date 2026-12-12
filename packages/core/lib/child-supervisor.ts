import { type Client, createClient } from "@yaa/contracts/client";
import { CRASH_LIMIT, recordCrash } from "@yaa/contracts/crash-budget";
import type { Logger } from "@yaa/contracts/log";
import type { Port, ProtocolDefinition } from "@yaa/contracts/protocol";

export type ChildSupervisorOptions<P extends ProtocolDefinition> = {
	// What the child is called in the log and in errors, such as "plugin host".
	name: string;
	protocol: P;
	// Asks main to fork the child; its port arrives through `attach` with the
	// same id.
	request(id: number): void;
	// Asks main to stop the running child, if any.
	stop(): void;
	// A new client, before any request goes out: subscribe to its events here.
	setup(client: Client<P>): void;
	// The child's port, as it arrives: returns the end the client talks on,
	// having served anything else the port carries.
	connect(port: Port): Port;
	log: Logger;
	// The child went away. Whatever it held is gone with it.
	onLost(): void;
	now?: () => number;
};

export type ChildSupervisor<P extends ProtocolDefinition> = {
	client(): Client<P>;
	restart(): void;
	isRunning(): boolean;
	isStopped(): boolean;
	attach(port: Port, id: number): void;
};

// Decides when a child process runs (docs/spec/00-overview.md): it starts on
// first use, and after it crashes it starts again on the next use, until it
// crashes too often. An intentional restart resets the crash budget and starts
// fresh without counting as a crash
// (docs/decisions/0049-plugin-reload-restarts-the-host.md).
export const createChildSupervisor = <P extends ProtocolDefinition>({
	name,
	protocol,
	request,
	stop,
	setup,
	connect,
	log,
	onLost,
	now = Date.now,
}: ChildSupervisorOptions<P>): ChildSupervisor<P> => {
	// The child being started or running. Requests made before its port
	// arrives wait in the client.
	let current: Client<P> | undefined;
	let currentPort: Port | undefined;
	// The latest request for a child; a port answering an earlier one, or a
	// child replaced since, is not the current child.
	let requested = 0;
	let crashes: number[] = [];
	let stopped = false;

	const start = (): Client<P> => {
		const client = createClient(protocol);
		setup(client);
		current = client;
		log.info(`starting the ${name}`);
		requested += 1;
		request(requested);
		return client;
	};

	// What was asked of a child that is gone gets no reply.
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
				`the ${name} stopped ${CRASH_LIMIT} times within a minute; not restarting it`,
			);
		} else {
			log.warn(`the ${name} stopped`);
		}
		onLost();
	};

	return {
		client() {
			if (stopped) {
				throw new Error(
					`The ${name} kept crashing and was stopped. Restart yaa to try again.`,
				);
			}
			return current ?? start();
		},
		// Ignores the old child's exit so it does not count as a crash, and
		// clears any stopped state so a fixed child can run again.
		restart() {
			requested += 1;
			const port = currentPort;
			drop();
			crashes = [];
			stopped = false;
			port?.close();
			stop();
			onLost();
		},
		isRunning: () => current !== undefined,
		isStopped: () => stopped,
		// The port to the child main forked for request `id`.
		attach(port, id) {
			if (current === undefined || id !== requested) {
				log.info(`closing the port of a ${name} replaced meanwhile`);
				port.close();
				return;
			}
			const clientPort = connect(port);
			currentPort = clientPort;
			current.attach(clientPort);
			clientPort.onClose(() => {
				if (requested === id) lost();
			});
		},
	};
};
