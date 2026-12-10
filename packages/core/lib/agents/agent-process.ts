import { createInterface } from "node:readline";
import { Readable, Writable } from "node:stream";
import { stripVTControlCharacters } from "node:util";
import { ndJsonStream } from "@agentclientprotocol/sdk/unstable";
import type { Logger } from "@yaa/contracts/log";
import type { Machine } from "../machine/machine.ts";
import type { AgentConnection } from "./acp-session.ts";
import type { AgentLaunch } from "./agent-launch.ts";

// The last lines of stderr an exit is reported with.
const TAIL_LINES = 20;

export type AgentProcess = AgentConnection & {
	// Ends the agent and everything it started.
	stop(): void;
	// Ends them without waiting.
	kill(): void;
};

export type StartAgent = (agent: {
	launch: AgentLaunch;
	cwd: string;
	log: Logger;
}) => AgentProcess;

// Starts an agent in a folder of the machine and watches it: its stderr is
// logged, and `exited` says how it ended, with what it said last.
export const startAgentOn =
	(machine: Pick<Machine, "start">): StartAgent =>
	({ launch: { command, args, env }, cwd, log }) => {
		const child = machine.start(command, args, { cwd, env });
		const tail: string[] = [];
		createInterface({ input: child.stderr }).on("line", (line) => {
			const text = stripVTControlCharacters(line);
			log.info(text);
			tail.push(text);
			if (tail.length > TAIL_LINES) tail.shift();
		});
		const exited = child.ended.then(({ code, signal, failed }) => {
			const how =
				failed !== undefined
					? `could not start: ${failed}`
					: signal === null
						? `exited with code ${code}`
						: `was ended by signal ${signal}`;
			return [how, ...tail].join("\n");
		});

		return {
			stream: ndJsonStream(
				Writable.toWeb(child.stdin),
				Readable.toWeb(child.stdout),
			),
			exited,
			stop: child.stop,
			kill: child.kill,
		};
	};
