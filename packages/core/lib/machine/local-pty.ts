import { accessSync, constants, readlinkSync } from "node:fs";
import { basename } from "node:path";
import { spawn } from "node-pty";
import { signalGroup } from "../process-group.ts";
import type { SpawnPty } from "./machine.ts";

// What node-pty's resize says of a pseudo-terminal that is closed.
const CLOSED = /\b(ENOTTY|EBADF)\b/;

// What a program in a terminal starts from: the app's environment without
// what Electron and yaa set for the app itself.
const ownEnv = () =>
	Object.fromEntries(
		Object.entries(process.env).filter(
			([name]) => !/^(ELECTRON|YAA)_/.test(name),
		),
	);

export const spawnLocalPty: SpawnPty = ({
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
		env: { ...ownEnv(), ...env },
		cols,
		rows,
		// On Windows, the ConPTY node-pty ships rather than the system's:
		// ending a terminal with the system's starts a helper that cannot
		// attach to the console, and the core then does not quit.
		useConptyDll: true,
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
		// program is signalled by itself too. Windows has no signals: there the
		// program and what it started end at once.
		signal(name) {
			signalGroup(child.pid, name);
			if (process.platform !== "win32") child.kill(name);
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
