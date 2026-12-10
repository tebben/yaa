import { accessSync, constants, readlinkSync } from "node:fs";
import { basename } from "node:path";
import type { TerminalSize } from "@yaa/contracts/terminals";
import { spawn } from "node-pty";
import { signalGroup } from "../process-group.ts";

// A program running in a pseudo-terminal.
export type Pty = {
	write(data: string): void;
	resize(size: TerminalSize): void;
	// A paused program blocks once the pseudo-terminal's buffer is full.
	pause(): void;
	resume(): void;
	kill(): void;
	// Signals the program and what it started that stayed in its group.
	signal(name: NodeJS.Signals): void;
	onData(listener: (data: string) => void): void;
	onExit(listener: (exit: Exit) => void): void;
	// The program in the foreground.
	title(): string;
	// The shell's working directory, where the system tells it.
	cwd(): string | undefined;
};

// How a program ended: its exit code, or the number of the signal that ended
// it.
export type Exit = { code: number; signal: number | undefined };

// What node-pty's resize says of a pseudo-terminal that is closed.
const CLOSED = /\b(ENOTTY|EBADF)\b/;

export type SpawnPty = (
	options: TerminalSize & {
		shell: string;
		args?: string[];
		cwd: string;
		env: NodeJS.ProcessEnv;
	},
) => Pty;

export const spawnPty: SpawnPty = ({
	shell,
	args = [],
	cwd,
	env,
	cols,
	rows,
}) => {
	// node-pty reports a program it cannot run only as one that ended at once.
	accessSync(shell, constants.X_OK);
	const child = spawn(shell, args, {
		name: "xterm-256color",
		cwd,
		env,
		cols,
		rows,
	});
	// Until the program writes, it may not have changed to its directory yet:
	// the system then still reports the directory core runs in.
	let wrote = false;
	return {
		write: (data) => child.write(data),
		resize({ cols, rows }) {
			try {
				child.resize(cols, rows);
			} catch (error) {
				// node-pty reports an ended program a moment after its
				// pseudo-terminal closes, and in between it cannot be sized:
				// nothing is left to size.
				if (!(error instanceof Error && CLOSED.test(error.message)))
					throw error;
			}
		},
		pause: () => child.pause(),
		resume: () => child.resume(),
		kill: () => child.kill(),
		// A program in a pseudo-terminal leads a process group of its own, but
		// not at once: just after spawn the group may not be there yet, so the
		// program is signalled by itself too.
		signal(name) {
			signalGroup(child.pid, name);
			child.kill(name);
		},
		onData: (listener) => {
			child.onData((data) => {
				wrote = true;
				listener(data);
			});
		},
		onExit: (listener) => {
			child.onExit(({ exitCode, signal }) =>
				// node-pty gives 0 for a program no signal ended.
				listener({ code: exitCode, signal: signal || undefined }),
			);
		},
		title: () => basename(child.process),
		cwd() {
			if (!wrote) return undefined;
			try {
				return readlinkSync(`/proc/${child.pid}/cwd`);
			} catch (error) {
				// The process has ended, or the system has no /proc.
				if (!(error instanceof Error && "code" in error)) throw error;
				return undefined;
			}
		},
	};
};
