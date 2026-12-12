import type { LogRecord } from "@yaa/contracts/log";
import type {
	ChildProcess,
	ToChildMessage,
} from "@yaa/contracts/process-control";
import {
	MessageChannelMain,
	type MessagePortMain,
	type UtilityProcess,
} from "electron";
import type { ForkNode } from "./fork-node.ts";

type ChildOptions = {
	child: ChildProcess;
	entry: string;
	forkNode: ForkNode;
	environment: Promise<NodeJS.ProcessEnv>;
	// The core's end of the channel to the child forked for request `id`.
	onPort(port: MessagePortMain, id: number): void;
	log(record: LogRecord): void;
};

// Forks a child process, such as the plugin host, when the core asks for
// one. The core's supervisor decides when; main only forks and
// hands the core its port (docs/decisions/0018-core-transport-messageport.md).
export const createChildProcess = ({
	child: name,
	entry,
	forkNode,
	environment,
	onPort,
	log,
}: ChildOptions) => {
	let child: UtilityProcess | undefined;

	const stop = () => {
		child?.kill();
		child = undefined;
	};

	return {
		// Replaces any of this child still running.
		async start(id: number) {
			// The core asks only once it runs, so the environment is known.
			const env = await environment;
			stop();
			const forked = forkNode(entry, `yaa-${name}`, env);
			child = forked;
			forked.once("spawn", () => {
				const { port1, port2 } = new MessageChannelMain();
				const connect: ToChildMessage = { kind: "connect" };
				forked.postMessage(connect, [port2]);
				onPort(port1, id);
			});
			forked.on("exit", (code) => {
				if (child === forked) child = undefined;
				log({
					at: Date.now(),
					level: code === 0 ? "info" : "error",
					source: "main",
					message: `${name} exited`,
					data: { code },
				});
			});
		},
		stop,
	};
};
