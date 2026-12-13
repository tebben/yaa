import { homedir } from "node:os";
import spawn from "cross-spawn";
import { KILL_AFTER_MS, signalGroup } from "../process-group.ts";
import { localFiles } from "./local-files.ts";
import { spawnLocalPty } from "./local-pty.ts";
import { localShells } from "./local-shells.ts";
import { watchLocalTree } from "./local-watch-tree.ts";
import type { Machine, MachineEnv, ProcessEnd } from "./machine.ts";

const withEnv = (env: MachineEnv | undefined) =>
	env === undefined ? {} : { env: { ...process.env, ...env } };

const withCwd = (cwd: string | undefined) => (cwd === undefined ? {} : { cwd });

// What every program core starts here is started with. A group of its own,
// on Unix, has no terminal to ask anything on, and is stopped as a whole
// (process-group.ts); Windows would give such a program a console window of
// its own, and gives none to a hidden one. cross-spawn, Node's own spawn
// outside Windows, runs a batch file there, as npm installs programs,
// through cmd with its arguments quoted.
const SPAWN = {
	detached: process.platform !== "win32",
	windowsHide: true,
} as const;

// Node's execFile's default, which `run` keeps.
const DEFAULT_MAX_BUFFER = 1024 * 1024;

const shells = localShells();

// This machine.
export const localMachine: Machine = {
	files: localFiles,
	pty: spawnLocalPty,
	shell: shells.shell,
	home: homedir(),
	commandLine: shells.commandLine,
	watchTree: watchLocalTree,
	run: (command, args, { cwd, env, input, maxBuffer } = {}) =>
		new Promise((resolve, reject) => {
			const child = spawn(command, args, {
				...withCwd(cwd),
				...withEnv(env),
				windowsHide: true,
			});
			const out: Buffer[] = [];
			const err: Buffer[] = [];
			let problem: Error | undefined;
			// Each stream holds at most the limit, as Node's execFile keeps it.
			const limit = maxBuffer ?? DEFAULT_MAX_BUFFER;
			const gather = (into: Buffer[]) => {
				let size = 0;
				return (chunk: Buffer) => {
					size += chunk.length;
					if (size > limit) {
						problem ??= new Error(`${command} wrote more than ${limit} bytes`);
						child.kill();
						return;
					}
					into.push(chunk);
				};
			};
			child.stdout?.on("data", gather(out));
			child.stderr?.on("data", gather(err));
			child.on("error", (error) => {
				problem ??= error;
			});
			child.on("close", (code) => {
				if (problem !== undefined) reject(problem);
				else if (code === null) {
					reject(new Error(`${command} was ended by a signal`));
				} else {
					resolve({
						code,
						stdout: Buffer.concat(out),
						stderr: Buffer.concat(err).toString(),
					});
				}
			});
			// A program that ends without reading its input closes the pipe
			// first: its code tells how it went.
			child.stdin?.on("error", () => undefined);
			child.stdin?.end(input);
		}),
	start(command, args, { cwd, env } = {}) {
		const child = spawn(command, args, {
			...withCwd(cwd),
			...withEnv(env),
			...SPAWN,
			stdio: ["pipe", "pipe", "pipe"],
		});
		const { stdin, stdout, stderr } = child;
		// Piped, as asked above.
		if (stdin === null || stdout === null || stderr === null) {
			throw new Error(`${command} started without its pipes`);
		}
		let killing: NodeJS.Timeout | undefined;
		let over = false;
		const ended = new Promise<ProcessEnd>((resolve) => {
			let failed: string | undefined;
			child.on("error", (error) => {
				failed = error.message;
			});
			child.on("close", (code, signal) => {
				over = true;
				clearTimeout(killing);
				resolve({ code, signal, failed });
			});
		});
		return {
			stdin,
			stdout,
			stderr,
			ended,
			stop() {
				if (over || killing !== undefined) return;
				signalGroup(child.pid, "SIGTERM");
				killing = setTimeout(
					() => signalGroup(child.pid, "SIGKILL"),
					KILL_AFTER_MS,
				);
			},
			kill() {
				if (!over) signalGroup(child.pid, "SIGKILL");
			},
		};
	},
};
