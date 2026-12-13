import { constants } from "node:os";
import { errorMessage } from "@yaa/contracts/errors";
import type { TerminalSize } from "@yaa/contracts/terminals";
import type {
	CommandLine,
	Exit,
	Machine,
	MachineEnv,
	Pty,
	SpawnPty,
} from "../machine/machine.ts";
import { KILL_AFTER_MS } from "../process-group.ts";
import { createOutputLines } from "./output-lines.ts";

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
	// Runs the command in the machine's POSIX shell; the problem when it did
	// not succeed.
	run(command: TaskCommand): Promise<{ problem?: string }>;
	// Hands the terminal over to a shell in the same PTY once no task command
	// is running; returns false if already closed, already handed off, or a
	// child is running.
	shell(program: string): boolean;
};

type TaskPtyOptions = TerminalSize & {
	spawn: SpawnPty;
	commandLine: Machine["commandLine"];
	cwd: string;
	env: MachineEnv;
};

const signalName = (number: number) =>
	Object.entries(constants.signals).find(
		([, value]) => value === number,
	)?.[0] ?? String(number);

const problemOf = ({ code, signal }: Exit) => {
	if (signal !== undefined) return `ended by signal ${signalName(signal)}`;
	return code === 0 ? undefined : `exit code ${code}`;
};

// A pseudo-terminal that outlives its task commands: what is typed, its size
// and its flow go to the command running now, and it can stay until closed or
// hand over to a shell whose exit ends the terminal.
export const createTaskPty = ({
	spawn,
	commandLine,
	cwd,
	env,
	...initial
}: TaskPtyOptions): TaskPty => {
	let size: TerminalSize = initial;
	let child: Pty | undefined;
	let paused = false;
	// Set once the terminal is closed.
	let closed = false;
	let handedOff = false;
	let stop: (() => void) | undefined;
	let output = (_: string) => {};
	let exited = (_: Exit) => {};

	const run = ({ command, signal, line }: TaskCommand) =>
		new Promise<{ problem?: string }>((resolve) => {
			if (closed || handedOff || signal.aborted) {
				resolve({ problem: "Stopped" });
				return;
			}
			// The shell leads the terminal's session until the command has
			// ended. Left last, the command would replace the shell and lead it:
			// one that closes its output as it exits, as cp does, closes the
			// terminal, whose hangup then ends it by SIGHUP.
			let script: CommandLine;
			try {
				script = commandLine(`${command}\nexit $?`, { login: false });
			} catch (error) {
				resolve({ problem: errorMessage(error) });
				return;
			}
			const started = spawn({
				shell: script.program,
				args: script.args,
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

	const shell = (program: string) => {
		if (closed || handedOff || child !== undefined) return false;
		const started = spawn({ shell: program, cwd, env, ...size });
		handedOff = true;
		child = started;
		if (paused) started.pause();
		stop = () => started.kill();
		started.onData((data) => output(data));
		started.onExit((exit) => {
			child = undefined;
			stop = undefined;
			exited(exit);
		});
		return true;
	};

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
			onExit: (listener) => {
				exited = listener;
			},
			title: () => child?.title() ?? "done",
			cwd: () => child?.cwd(),
		},
		print: (text) => output(`${text.replaceAll("\n", "\r\n")}\r\n`),
		run,
		shell,
	};
};
