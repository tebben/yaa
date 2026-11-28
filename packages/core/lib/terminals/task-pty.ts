import { constants } from "node:os";
import type { TerminalSize } from "@yaa/contracts/terminals";
import { KILL_AFTER_MS } from "../process-group.ts";
import { createOutputLines } from "./output-lines.ts";
import type { Exit, Pty, SpawnPty } from "./pty.ts";

export type TaskCommand = {
	command: string;
	// Aborting ends the command and everything it started.
	signal: AbortSignal;
	// Each line it writes, as plain text.
	line(text: string): void;
};

// A terminal's side for work core runs in it: lines core writes itself and
// commands, one after the other.
export type TaskPty = {
	pty: Pty;
	print(text: string): void;
	// Runs the command with sh; the problem when it did not succeed.
	run(command: TaskCommand): Promise<{ problem?: string }>;
};

type TaskPtyOptions = TerminalSize & {
	spawn: SpawnPty;
	cwd: string;
	env: NodeJS.ProcessEnv;
};

const signalName = (number: number) =>
	Object.entries(constants.signals).find(
		([, value]) => value === number,
	)?.[0] ?? String(number);

const problemOf = ({ code, signal }: Exit) => {
	if (signal !== undefined) return `ended by signal ${signalName(signal)}`;
	return code === 0 ? undefined : `exit code ${code}`;
};

// A pseudo-terminal that outlives its programs: what is typed, its size and
// its flow go to the command running now, and it never exits, so the screen
// stays until the terminal is closed.
export const createTaskPty = ({
	spawn,
	cwd,
	env,
	...initial
}: TaskPtyOptions): TaskPty => {
	let size: TerminalSize = initial;
	let child: Pty | undefined;
	let paused = false;
	// Set once the terminal is closed.
	let closed = false;
	let stop: (() => void) | undefined;
	let output = (_: string) => {};

	const run = ({ command, signal, line }: TaskCommand) =>
		new Promise<{ problem?: string }>((resolve) => {
			if (closed || signal.aborted) {
				resolve({ problem: "Stopped" });
				return;
			}
			const started = spawn({
				shell: "/bin/sh",
				args: ["-c", command],
				cwd,
				env,
				...size,
			});
			child = started;
			if (paused) started.pause();
			const lines = createOutputLines(line);
			let killing: NodeJS.Timeout | undefined;
			const end = () => {
				// A paused program's end would not be read.
				if (paused) started.resume();
				started.signal("SIGTERM");
				killing = setTimeout(() => started.signal("SIGKILL"), KILL_AFTER_MS);
			};
			stop = end;
			signal.addEventListener("abort", end, { once: true });
			started.onData((data) => {
				lines.write(data);
				output(data);
			});
			started.onExit((exit) => {
				clearTimeout(killing);
				signal.removeEventListener("abort", end);
				child = undefined;
				stop = undefined;
				lines.end();
				const problem = closed ? "Stopped" : problemOf(exit);
				resolve(problem === undefined ? {} : { problem });
			});
		});

	return {
		pty: {
			write: (data) => child?.write(data),
			resize(next) {
				size = next;
				child?.resize(next);
			},
			pause() {
				paused = true;
				child?.pause();
			},
			resume() {
				paused = false;
				child?.resume();
			},
			kill() {
				closed = true;
				stop?.();
			},
			signal: (name) => child?.signal(name),
			onData: (listener) => {
				output = listener;
			},
			onExit: () => {},
			title: () => child?.title() ?? "done",
			cwd: () => undefined,
		},
		print: (text) => output(`${text.replaceAll("\n", "\r\n")}\r\n`),
		run,
	};
};
