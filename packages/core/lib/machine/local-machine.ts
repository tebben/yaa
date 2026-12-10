import { execFile, spawn } from "node:child_process";
import { homedir } from "node:os";
import { KILL_AFTER_MS, signalGroup } from "../process-group.ts";
import { localFiles } from "./local-files.ts";
import { spawnLocalPty } from "./local-pty.ts";
import { watchLocalTree } from "./local-watch-tree.ts";
import type { Machine, MachineEnv, ProcessEnd } from "./machine.ts";

const withEnv = (env: MachineEnv | undefined) =>
	env === undefined ? {} : { env: { ...process.env, ...env } };

const withCwd = (cwd: string | undefined) => (cwd === undefined ? {} : { cwd });

// This machine.
export const localMachine: Machine = {
	files: localFiles,
	pty: spawnLocalPty,
	shell: process.env["SHELL"] || "/bin/sh",
	home: homedir(),
	watchTree: watchLocalTree,
	run: (command, args, { cwd, env, input, maxBuffer } = {}) =>
		new Promise((resolve, reject) => {
			const child = execFile(
				command,
				args,
				{
					...withCwd(cwd),
					...withEnv(env),
					...(maxBuffer === undefined ? {} : { maxBuffer }),
					encoding: "buffer",
				},
				(error, stdout, stderr) => {
					const text = stderr.toString();
					if (error === null) resolve({ code: 0, stdout, stderr: text });
					else if (typeof error.code === "number") {
						resolve({ code: error.code, stdout, stderr: text });
					} else reject(error);
				},
			);
			child.stdin?.end(input);
		}),
	start(command, args, { cwd, env } = {}) {
		const child = spawn(command, args, {
			...withCwd(cwd),
			...withEnv(env),
			// A session of its own has no terminal to ask anything on.
			detached: true,
			stdio: ["pipe", "pipe", "pipe"],
		});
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
			stdin: child.stdin,
			stdout: child.stdout,
			stderr: child.stderr,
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
